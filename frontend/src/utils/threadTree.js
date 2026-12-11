const REPLY_PREFIX_REGEX = /^Replying to @([^\n]+?) \(#(\d+)\):\r?\n([\s\S]*)$/;
const EMAIL_REPLY_PREFIX_REGEX = /^\[Email reply from ([^\]]+)\]\s*(?:\r?\n)*/;
const STAFF_ROLES = new Set(['agent', 'department-manager', 'general-manager', 'admin']);

function extractDisplaySender(rawLabel = '') {
  const trimmed = String(rawLabel || '').trim();
  if (!trimmed) return 'External Email';
  const bracketMatch = trimmed.match(/^([^<]+)<([^>]+)>$/);
  if (bracketMatch && bracketMatch[1].trim()) {
    return bracketMatch[1].trim();
  }
  return trimmed;
}

export function formatThreadEmail(thread) {
  if (!thread) return '';
  if (thread.user?.email) return thread.user.email;
  const match =
    typeof thread.message === 'string' &&
    thread.message.match(/^\[Email reply from ([^\]]+)\]/);
  if (!match) return '';
  const angleMatch = match[1].match(/<([^>]+)>/);
  if (angleMatch) return angleMatch[1].trim();
  return match[1].includes('@') ? match[1].trim() : '';
}

export function formatThreadAuthor(thread) {
  if (!thread) return 'User';
  if (thread.is_system) return 'System';
  if (thread.user?.name) return thread.user.name;
  const match =
    typeof thread.message === 'string' &&
    thread.message.match(/^\[Email reply from ([^\]]+)\]/);
  if (!match) return 'External Email';
  return match[1].replace(/<[^>]+>/g, '').trim() || match[1].trim();
}

/**
 * Formats a reply payload so parent-child linkage persists via the existing
 * backend `message` column and reads naturally in email notifications.
 */
export function formatReplyMessage(parentThread, body) {
  const cleanBody = (body || '').trim();
  if (!parentThread?.id) return cleanBody;
  const authorName = formatThreadAuthor(parentThread).replace(/[\r\n]+/g, ' ').trim();
  return `Replying to @${authorName} (#${parentThread.id}):\n${cleanBody}`;
}

/**
 * Extracts parent reference metadata and strips internal/email prefixes
 * so rendered comments display clean message text.
 */
export function parseThreadReplyMeta(thread) {
  const raw = typeof thread?.message === 'string' ? thread.message : '';
  if (thread?.is_system) {
    return { parentId: null, replyToName: null, cleanMessage: raw, emailFromLabel: null };
  }

  let parentId = null;
  let replyToName = null;
  let body = raw;

  const match = raw.match(REPLY_PREFIX_REGEX);
  if (match) {
    parentId = Number(match[2]);
    replyToName = match[1].trim();
    body = match[3];
  }

  let emailFromLabel = null;
  const emailMatch = body.match(EMAIL_REPLY_PREFIX_REGEX);
  if (emailMatch) {
    emailFromLabel = emailMatch[1].trim();
    body = body.slice(emailMatch[0].length);
  }

  return {
    parentId,
    replyToName,
    cleanMessage: body,
    emailFromLabel,
  };
}

/**
 * Classifies a thread entry's communication channel in the Email <-> Ticksy loop.
 */
export function getThreadChannelMeta(thread, ticket = null) {
  if (!thread || thread.is_system) {
    return { channel: 'system', label: 'System', isEmail: false, isStaff: false };
  }

  const roleName = thread.user?.role?.name;
  const isStaff = Boolean(roleName && STAFF_ROLES.has(roleName));
  const hasEmailPrefix =
    typeof thread.message === 'string' && EMAIL_REPLY_PREFIX_REGEX.test(thread.message);
  const ticketHasEmailContext = Boolean(
    ticket?.sender_email || ticket?.email_message_id || ticket?.created_by?.email
  );

  if (hasEmailPrefix || !thread.user) {
    return {
      channel: 'email_inbound',
      label: 'Email → Ticksy',
      isEmail: true,
      isStaff: false,
    };
  }

  if (isStaff) {
    return ticketHasEmailContext
      ? {
          channel: 'ticksy_to_email',
          label: 'Sent via Email',
          isEmail: true,
          isStaff: true,
        }
      : {
          channel: 'ticksy_web',
          label: 'Ticksy Reply',
          isEmail: false,
          isStaff: true,
        };
  }

  const isRequesterFromEmailTicket = Boolean(
    ticket?.sender_email &&
      thread.user?.email &&
      ticket.sender_email.toLowerCase() === thread.user.email.toLowerCase()
  );
  if (isRequesterFromEmailTicket && !parseThreadReplyMeta(thread).parentId) {
    return {
      channel: 'email_inbound',
      label: 'Email → Ticksy',
      isEmail: true,
      isStaff: false,
    };
  }

  return {
    channel: 'ticksy_web',
    label: 'Requester',
    isEmail: false,
    isStaff: false,
  };
}

function getThreadTimestamp(thread) {
  if (!thread?.created_at) return 0;
  const ms = new Date(thread.created_at).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function sortByOrder(nodes, order = 'asc') {
  const dir = order === 'desc' ? -1 : 1;
  return [...nodes].sort((a, b) => {
    const diff = getThreadTimestamp(a) - getThreadTimestamp(b);
    if (diff !== 0) return diff * dir;
    return ((a.id || 0) - (b.id || 0)) * dir;
  });
}

function wouldCreateCycle(nodeMap, childId, candidateParentId) {
  let curr = candidateParentId;
  const visited = new Set([childId]);
  while (curr != null) {
    if (visited.has(curr)) return true;
    visited.add(curr);
    const parentNode = nodeMap.get(curr);
    curr = parentNode ? parentNode.parentId : null;
  }
  return false;
}

/**
 * Converts a flat thread list into a hierarchical parent-child tree.
 * Automatically chains unlinked inbound email replies beneath the preceding
 * staff reply so Email <-> Ticksy conversations render as a connected graph.
 * Root threads follow `sortOrder` ('desc' = Most recent first, 'asc' = Oldest first),
 * while nested replies stay chronological ('asc') under their parent.
 */
export function buildThreadTree(threads = [], sortOrder = 'desc', options = {}) {
  const { ticket = null, autoChainEmail = true } = options;
  const list = Array.isArray(threads) ? threads : [];
  const nodeMap = new Map();

  for (const thread of list) {
    const meta = parseThreadReplyMeta(thread);
    const channelMeta = getThreadChannelMeta(thread, ticket);
    nodeMap.set(thread.id, {
      ...thread,
      parentId: meta.parentId,
      replyToName: meta.replyToName,
      cleanMessage: meta.cleanMessage,
      emailFromLabel: meta.emailFromLabel,
      channelMeta,
      autoLinked: false,
      children: [],
    });
  }

  if (autoChainEmail) {
    const chronoNodes = sortByOrder(
      Array.from(nodeMap.values()).filter((n) => !n.is_system),
      'asc'
    );
    let latestStaffNode = null;
    for (const node of chronoNodes) {
      if (node.channelMeta?.isStaff) {
        latestStaffNode = node;
      } else if (
        node.channelMeta?.channel === 'email_inbound' &&
        node.parentId == null &&
        latestStaffNode &&
        latestStaffNode.id !== node.id &&
        !wouldCreateCycle(nodeMap, node.id, latestStaffNode.id)
      ) {
        node.parentId = latestStaffNode.id;
        node.autoLinked = true;
        node.replyToName = formatThreadAuthor(latestStaffNode);
      }
    }
  }

  const roots = [];
  for (const node of nodeMap.values()) {
    const parent =
      node.parentId != null && !node.is_system ? nodeMap.get(node.parentId) : null;
    if (
      parent &&
      !parent.is_system &&
      parent.id !== node.id &&
      !wouldCreateCycle(nodeMap, node.id, parent.id)
    ) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortChildrenRecursively = (node) => {
    if (node.children.length > 0) {
      node.children = sortByOrder(node.children, 'asc');
      node.children.forEach(sortChildrenRecursively);
    }
  };

  roots.forEach(sortChildrenRecursively);
  return sortByOrder(roots, sortOrder);
}

/**
 * Safely tokenizes lightweight inline formatting (**bold**, *italic*, __underline__, @mention)
 * into plain objects for React rendering without HTML injection.
 */
export function parseFormattedSegments(text = '') {
  if (!text) return [];
  const pattern = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|@[A-Za-z0-9._-]+(?:\s+[A-Z][A-Za-z0-9._-]*)?)/g;
  const segments = [];
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ type: 'bold', value: token.slice(2, -2) });
    } else if (token.startsWith('__') && token.endsWith('__')) {
      segments.push({ type: 'underline', value: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ type: 'italic', value: token.slice(1, -1) });
    } else if (token.startsWith('@')) {
      segments.push({ type: 'mention', value: token });
    } else {
      segments.push({ type: 'text', value: token });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return segments;
}
