import React, { useState, useMemo, useRef, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { AnimatePresence, m } from 'framer-motion';
import { toast } from 'react-toastify';
import {
  Bold,
  Italic,
  Underline,
  Paperclip,
  Image as ImageIcon,
  Smile,
  AtSign,
  ArrowUpDown,
  ChevronDown,
  MessageSquare,
  MoreHorizontal,
  BadgeCheck,
  X,
  Lock,
  Copy,
  CornerDownRight,
  Mail,
} from 'lucide-react';
import api from '../../services/api';
import Avatar from '../common/Avatar';
import {
  buildThreadTree,
  formatThreadAuthor,
  formatThreadEmail,
  parseFormattedSegments,
} from '../../utils/threadTree';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 3;
const ACCEPTED_FILE_TYPES =
  'image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip';
const QUICK_EMOJIS = ['👍', '✅', '🙏', '👀', '🎉', '💡', '⚠️', '😊'];
const STAFF_ROLES = new Set(['agent', 'department-manager', 'general-manager', 'admin']);

export const AttachmentList = ({ attachments }) => {
  const normalizeAttachments = (attachs) => {
    if (!attachs) return [];
    if (Array.isArray(attachs)) {
      return attachs.filter((u) => typeof u === 'string' && u.trim());
    }
    if (typeof attachs === 'string') {
      try {
        const parsed = JSON.parse(attachs);
        return Array.isArray(parsed)
          ? parsed.filter((u) => typeof u === 'string' && u.trim())
          : [];
      } catch {
        return attachs.trim() ? [attachs] : [];
      }
    }
    return [];
  };

  const urls = normalizeAttachments(attachments);
  if (!urls.length) return null;

  const handleOpenAttachment = async (e, url) => {
    if (url.includes('/tickets/') && url.includes('/attachments/')) {
      e.preventDefault();
      try {
        const idx = url.indexOf('/tickets/');
        const relPath = url.slice(idx);
        const res = await api.get(relPath, { responseType: 'blob' });
        const blobUrl = window.URL.createObjectURL(res.data);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
      } catch (err) {
        toast.error(err.response?.data?.detail || 'Failed to download attachment');
      }
    }
  };

  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      {urls.map((url, index) => (
        <a
          key={`${url}-${index}`}
          href={url}
          onClick={(e) => handleOpenAttachment(e, url)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/80 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors"
        >
          <Paperclip className="h-3.5 w-3.5 text-slate-400" />
          <span className="truncate max-w-[180px]">{url.split('/').pop()}</span>
        </a>
      ))}
    </div>
  );
};

const FormattedBody = ({ text }) => {
  const segments = useMemo(() => parseFormattedSegments(text), [text]);
  if (!text) return null;

  return (
    <p className="mt-1 text-[13px] leading-relaxed text-slate-700 dark:text-zinc-300 whitespace-pre-wrap break-words">
      {segments.map((seg, idx) => {
        if (seg.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
              {seg.value}
            </strong>
          );
        }
        if (seg.type === 'italic') {
          return (
            <em key={idx} className="italic">
              {seg.value}
            </em>
          );
        }
        if (seg.type === 'underline') {
          return (
            <span key={idx} className="underline underline-offset-2">
              {seg.value}
            </span>
          );
        }
        if (seg.type === 'mention') {
          return (
            <span
              key={idx}
              className="font-medium text-[#EA580C] dark:text-orange-400"
            >
              {seg.value}
            </span>
          );
        }
        return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
      })}
    </p>
  );
};

function parseUtcDate(iso) {
  if (!iso) return null;
  if (iso instanceof Date) return Number.isNaN(iso.getTime()) ? null : iso;
  const raw = String(iso).trim();
  if (!raw) return null;
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(raw);
  const normalized = !hasZone && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw)
    ? `${raw.replace(' ', 'T')}Z`
    : raw;
  const dt = new Date(normalized);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatRelativeTime(iso) {
  const dt = parseUtcDate(iso);
  if (!dt) return '';
  return formatDistanceToNow(dt, { addSuffix: true });
}

function formatExactTime(iso) {
  const dt = parseUtcDate(iso);
  if (!dt) return '';
  return dt.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

const ThreadComposer = ({
  placeholder = 'Add comment...',
  submitLabel = 'Submit',
  submittingLabel = 'Submitting...',
  onSubmit,
  onCancel,
  mentionCandidates = [],
  compact = false,
  autoFocus = false,
  replyingToAuthor = null,
}) => {
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const toolbarPopoverRef = useRef(null);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (!emojiOpen && !mentionOpen) return undefined;
    const handleOutside = (e) => {
      if (toolbarPopoverRef.current && !toolbarPopoverRef.current.contains(e.target)) {
        setEmojiOpen(false);
        setMentionOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [emojiOpen, mentionOpen]);

  const insertAroundSelection = (prefix, suffix = '', fallbackText = '') => {
    const el = textareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${prefix}${fallbackText}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const selected = message.slice(start, end) || fallbackText;
    const nextValue =
      message.slice(0, start) + prefix + selected + suffix + message.slice(end);
    setMessage(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + prefix.length + selected.length;
      el.setSelectionRange(
        selected === fallbackText && fallbackText ? start + prefix.length : cursorPos,
        selected === fallbackText && fallbackText
          ? start + prefix.length + fallbackText.length
          : cursorPos
      );
    });
  };

  const handleFilesSelected = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) return;

    if (picked.length + files.length > MAX_FILES) {
      toast.error(`Maximum ${MAX_FILES} files allowed.`);
      return;
    }

    const valid = picked.filter((f) => {
      if (f.size > MAX_FILE_SIZE) {
        toast.error(`${f.name} exceeds 5MB limit.`);
        return false;
      }
      return true;
    });

    if (valid.length > 0) {
      setFiles((prev) => [...prev, ...valid]);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if ((!message.trim() && files.length === 0) || submitting) return;

    setSubmitting(true);
    try {
      const ok = await onSubmit({ message: message.trim(), files });
      if (ok !== false) {
        setMessage('');
        setFiles([]);
        setEmojiOpen(false);
        setMentionOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className={`rounded-xl bg-[#F4F4F5] dark:bg-zinc-800/80 border border-slate-200/60 dark:border-zinc-700/70 ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      }`}
    >
      {replyingToAuthor && (
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <CornerDownRight className="h-3 w-3 text-[#EA580C]" />
            Replying to <strong className="font-semibold text-slate-700 dark:text-zinc-200">{replyingToAuthor}</strong>
          </span>
        </div>
      )}

      <textarea
        ref={textareaRef}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={placeholder}
        rows={compact ? 2 : 3}
        className="w-full resize-none border-0 bg-transparent p-0 text-[13px] leading-relaxed text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-0"
      />

      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {files.map((file, idx) => (
            <span
              key={`${file.name}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-700 px-2.5 py-1 text-xs text-slate-700 dark:text-zinc-300"
            >
              <Paperclip className="h-3 w-3 text-slate-400" />
              <span className="truncate max-w-[140px]">{file.name}</span>
              <button
                type="button"
                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                aria-label={`Remove ${file.name}`}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div
        ref={toolbarPopoverRef}
        className="relative mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-1"
      >
        <div className="flex items-center gap-0.5 sm:gap-1 text-slate-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => insertAroundSelection('**', '**', 'bold')}
            title="Bold"
            aria-label="Bold"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Bold className="h-3.5 w-3.5" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => insertAroundSelection('*', '*', 'italic')}
            title="Italic"
            aria-label="Italic"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Italic className="h-3.5 w-3.5" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => insertAroundSelection('__', '__', 'underline')}
            title="Underline"
            aria-label="Underline"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Underline className="h-3.5 w-3.5" strokeWidth={2.2} />
          </button>

          <span className="mx-1 h-4 w-px bg-slate-300/80 dark:bg-zinc-700" />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={`Attach file (${files.length}/${MAX_FILES})`}
            aria-label="Attach file"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Paperclip className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="Attach image"
            aria-label="Attach image"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ImageIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEmojiOpen((prev) => !prev);
              setMentionOpen(false);
            }}
            title="Insert emoji"
            aria-label="Insert emoji"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Smile className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (mentionCandidates.length > 0) {
                setMentionOpen((prev) => !prev);
                setEmojiOpen(false);
              } else {
                insertAroundSelection('@', '', '');
              }
            }}
            title="Mention participant"
            aria-label="Mention participant"
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <AtSign className="h-3.5 w-3.5" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
            accept={ACCEPTED_FILE_TYPES}
          />
          <input
            ref={imageInputRef}
            type="file"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
            accept="image/*"
          />
        </div>

        {/* Quick Emoji Popover */}
        {emojiOpen && (
          <div className="absolute left-0 bottom-10 z-30 flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1.5 shadow-popover">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  insertAroundSelection(em, ' ', '');
                  setEmojiOpen(false);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* Quick @Mention Popover */}
        {mentionOpen && mentionCandidates.length > 0 && (
          <div className="absolute left-20 bottom-10 z-30 w-52 max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1 shadow-popover">
            {mentionCandidates.map((person) => (
              <button
                key={person.key}
                type="button"
                onClick={() => {
                  insertAroundSelection(`@${person.name} `, '', '');
                  setMentionOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Avatar name={person.name} email={person.email} size="xs" />
                <span className="truncate font-medium">{person.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 ml-auto">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 transition-colors"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || (!message.trim() && files.length === 0)}
            className="rounded-full bg-[#EA580C] hover:bg-[#D94E08] px-5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {submitting ? submittingLabel : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
};

const GRAPH_EASE = [0.16, 1, 0.3, 1];

const ChannelBadge = ({ channelMeta }) => {
  if (!channelMeta || channelMeta.channel !== 'email_inbound') {
    return null;
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/80 dark:border-sky-800/70 bg-sky-50/90 dark:bg-sky-950/50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
      <Mail className="h-2.5 w-2.5 shrink-0" />
      <span>{channelMeta.label}</span>
    </span>
  );
};

const ThreadBranchConnector = ({
  compact = false,
  isLastBranch = false,
  highlighted = false,
  channel = 'ticksy_to_email',
  delay = 0,
}) => {
  const width = compact ? 28 : 40;
  const pathD = compact
    ? 'M 15.5 0 V 18 Q 15.5 28 24.5 28 H 28'
    : 'M 15.5 0 V 18 Q 15.5 30 27.5 30 H 40';

  const activeStrokeClass =
    channel === 'email_inbound'
      ? 'text-sky-400 dark:text-sky-500'
      : 'text-[#EA580C] dark:text-orange-400';

  const activeTrunkClass =
    channel === 'email_inbound'
      ? 'bg-sky-300 dark:bg-sky-700'
      : 'bg-orange-300 dark:bg-orange-700';

  return (
    <>
      {!isLastBranch && (
        <m.span
          aria-hidden="true"
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 0.25, delay, ease: GRAPH_EASE }}
          style={{ transformOrigin: 'top' }}
          className={`pointer-events-none absolute left-[15px] top-0 bottom-0 w-px transition-colors duration-200 ${
            highlighted ? activeTrunkClass : 'bg-slate-200 dark:bg-zinc-700'
          }`}
        />
      )}
      <svg
        width={width}
        height="34"
        viewBox={`0 0 ${width} 34`}
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 transition-colors duration-200 ${
          highlighted ? activeStrokeClass : 'text-slate-200 dark:text-zinc-700'
        }`}
      >
        <m.path
          d={pathD}
          stroke="currentColor"
          strokeWidth={highlighted ? '1.6' : '1.25'}
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.3, delay, ease: GRAPH_EASE }}
        />
      </svg>
    </>
  );
};

const ThreadNode = ({
  node,
  depth = 0,
  index = 0,
  canReply,
  replyingToId,
  onStartReply,
  onCancelReply,
  onSubmitNestedReply,
  mentionCandidates,
  newArrivalIds,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const author = formatThreadAuthor(node);
  const authorEmail = formatThreadEmail(node);
  const relTime = formatRelativeTime(node.created_at);
  const exactTime = formatExactTime(node.created_at);
  const isStaff = Boolean(node.user?.role?.name && STAFF_ROLES.has(node.user.role.name));
  const isReplyingHere = replyingToId === node.id;
  const children = node.children || [];
  const showChildren = !collapsed && children.length > 0;
  const hasBranches = showChildren || isReplyingHere;
  const channelMeta = node.channelMeta;
  const isNewArrival = Boolean(newArrivalIds?.has(node.id));
  const entranceDelay = Math.min(index * 0.045 + depth * 0.035, 0.28);

  if (node.is_system) {
    return (
      <m.div
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.2, delay: entranceDelay, ease: GRAPH_EASE }}
        className="flex items-center gap-2.5 py-1.5 text-xs text-slate-500 dark:text-zinc-400"
      >
        <span className="ml-3 h-2 w-2 rounded-full bg-slate-300 dark:bg-zinc-600 shrink-0" />
        <span className="flex-1 leading-relaxed">{node.cleanMessage || node.message}</span>
        {relTime && (
          <span
            title={exactTime}
            className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums shrink-0"
          >
            {relTime}
          </span>
        )}
      </m.div>
    );
  }

  const handleCopyText = async () => {
    setMenuOpen(false);
    try {
      await navigator.clipboard.writeText(node.cleanMessage || node.message || '');
      toast.success('Comment copied');
    } catch {
      toast.error('Unable to copy comment');
    }
  };

  const handleReplyClick = () => {
    if (isReplyingHere) {
      onCancelReply();
    } else {
      if (collapsed) setCollapsed(false);
      onStartReply(node);
    }
  };

  const arrivalRingClass = isNewArrival
    ? channelMeta?.channel === 'email_inbound'
      ? 'ring-2 ring-sky-400/50 bg-sky-50/40 dark:bg-sky-950/20 rounded-xl p-2 -m-2'
      : 'ring-2 ring-orange-400/50 bg-orange-50/40 dark:bg-orange-950/20 rounded-xl p-2 -m-2'
    : 'transition-all duration-500';

  return (
    <m.div
      id={`thread-${node.id}`}
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.26, delay: entranceDelay, ease: GRAPH_EASE }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative"
    >
      {/* Parent row + animated trunk line spanning from under avatar down to branches */}
      <div className={`relative flex items-start gap-3 ${arrivalRingClass}`}>
        {hasBranches && (
          <m.span
            aria-hidden="true"
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            transition={{ duration: 0.28, delay: entranceDelay + 0.05, ease: GRAPH_EASE }}
            style={{ transformOrigin: 'top' }}
            className={`pointer-events-none absolute left-[15px] top-9 bottom-0 w-px transition-colors duration-200 ${
              hovered || isReplyingHere
                ? channelMeta?.channel === 'email_inbound'
                  ? 'bg-sky-300 dark:bg-sky-700'
                  : 'bg-orange-300 dark:bg-orange-700'
                : 'bg-slate-200 dark:bg-zinc-700'
            }`}
          />
        )}

        <Avatar
          name={author}
          email={authorEmail}
          size="base"
          className="relative z-10 shrink-0"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
              {author}
            </span>
            {isStaff && (
              <BadgeCheck
                className="h-3.5 w-3.5 text-sky-500 shrink-0"
                aria-label="Verified support staff"
                title="Support Team"
              />
            )}
            <ChannelBadge channelMeta={channelMeta} />
            {relTime && (
              <span
                title={exactTime}
                className="text-xs text-slate-400 dark:text-zinc-500 tabular-nums"
              >
                {relTime}
              </span>
            )}
          </div>

          <FormattedBody text={node.cleanMessage} />
          <AttachmentList attachments={node.attachments} />

          {/* Action Row */}
          <div className="mt-2 flex items-center gap-3.5 text-xs text-slate-500 dark:text-zinc-400 flex-wrap">
            {canReply && (
              <button
                type="button"
                onClick={handleReplyClick}
                className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
                  isReplyingHere
                    ? 'text-[#EA580C]'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Reply</span>
              </button>
            )}

            {children.length > 0 && (
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors"
              >
                <ChevronDown
                  className={`h-3 w-3 transition-transform duration-200 ${
                    collapsed ? '-rotate-90' : 'rotate-0'
                  }`}
                />
                <span>
                  {collapsed
                    ? `Show ${children.length} ${children.length === 1 ? 'reply' : 'replies'}`
                    : `Hide ${children.length} ${children.length === 1 ? 'reply' : 'replies'}`}
                </span>
              </button>
            )}

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Comment actions"
                className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>

              {menuOpen && (
                <div className="absolute left-0 top-7 z-20 w-36 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1 shadow-popover">
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                    <span>Copy text</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Nested Replies + Inline Reply Composer with Animated Curved L-Connectors */}
      <AnimatePresence initial={false}>
        {hasBranches && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: GRAPH_EASE }}
            style={{ overflow: 'hidden' }}
          >
            {showChildren &&
              children.map((child, idx) => {
                const isLastBranch = idx === children.length - 1 && !isReplyingHere;
                return (
                  <div
                    key={child.id}
                    className={`relative pt-4 ${depth < 2 ? 'pl-10' : 'pl-6'}`}
                  >
                    <ThreadBranchConnector
                      compact={depth >= 2}
                      isLastBranch={isLastBranch}
                      highlighted={hovered}
                      channel={child.channelMeta?.channel}
                      delay={Math.min(entranceDelay + 0.05 + idx * 0.04, 0.32)}
                    />
                    <ThreadNode
                      node={child}
                      depth={depth + 1}
                      index={idx}
                      canReply={canReply}
                      replyingToId={replyingToId}
                      onStartReply={onStartReply}
                      onCancelReply={onCancelReply}
                      onSubmitNestedReply={onSubmitNestedReply}
                      mentionCandidates={mentionCandidates}
                      newArrivalIds={newArrivalIds}
                    />
                  </div>
                );
              })}

            {isReplyingHere && (
              <m.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: GRAPH_EASE }}
                className={`relative pt-4 ${depth < 2 ? 'pl-10' : 'pl-6'}`}
              >
                <ThreadBranchConnector
                  compact={depth >= 2}
                  isLastBranch
                  highlighted
                  channel="ticksy_to_email"
                />
                <ThreadComposer
                  compact
                  autoFocus
                  placeholder={`Reply to ${author}...`}
                  submitLabel="Reply"
                  submittingLabel="Replying..."
                  replyingToAuthor={author}
                  mentionCandidates={mentionCandidates}
                  onCancel={onCancelReply}
                  onSubmit={({ message, files }) =>
                    onSubmitNestedReply({ message, files, parentThread: node })
                  }
                />
              </m.div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </m.div>
  );
};

const TicketThreadSection = ({
  threads = [],
  ticket,
  canReply = true,
  isWatcher = false,
  isClosedLocked = false,
  onCreateReply,
}) => {
  const [sortOrder, setSortOrder] = useState('desc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [newArrivalIds, setNewArrivalIds] = useState(() => new Set());
  const sortMenuRef = useRef(null);
  const seenThreadIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!sortMenuOpen) return undefined;
    const close = (e) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target)) {
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [sortMenuOpen]);

  useEffect(() => {
    const currentIds = (threads || []).map((t) => t.id).filter((id) => id != null);
    if (!initializedRef.current) {
      currentIds.forEach((id) => seenThreadIdsRef.current.add(id));
      initializedRef.current = true;
      return undefined;
    }

    const freshIds = currentIds.filter((id) => !seenThreadIdsRef.current.has(id));
    if (freshIds.length === 0) return undefined;

    freshIds.forEach((id) => seenThreadIdsRef.current.add(id));
    setNewArrivalIds((prev) => {
      const next = new Set(prev);
      freshIds.forEach((id) => next.add(id));
      return next;
    });

    const timer = setTimeout(() => {
      setNewArrivalIds((prev) => {
        const next = new Set(prev);
        freshIds.forEach((id) => next.delete(id));
        return next;
      });
    }, 2600);

    return () => clearTimeout(timer);
  }, [threads]);

  const commentCount = useMemo(
    () => (threads || []).filter((t) => !t.is_system).length,
    [threads]
  );

  const isEmailOriginatedTicket = Boolean(ticket?.sender_email || ticket?.email_message_id);

  const threadTree = useMemo(
    () => buildThreadTree(threads, sortOrder, { ticket }),
    [threads, sortOrder, ticket]
  );

  const mentionCandidates = useMemo(() => {
    const map = new Map();
    const addPerson = (person) => {
      if (!person?.name) return;
      const key = person.email || String(person.id || person.name);
      if (!map.has(key)) {
        map.set(key, { key, name: person.name, email: person.email || '' });
      }
    };
    addPerson(ticket?.created_by);
    addPerson(ticket?.assigned_to);
    (threads || []).forEach((t) => {
      if (!t.is_system && t.user) addPerson(t.user);
    });
    return Array.from(map.values());
  }, [ticket, threads]);

  const handleNestedReplySubmit = async ({ message, files, parentThread }) => {
    const ok = await onCreateReply({ message, files, parentThread });
    if (ok !== false) {
      setReplyingTo(null);
    }
    return ok;
  };

  const originAuthor =
    ticket?.sender_name || ticket?.created_by?.name || ticket?.sender_email || 'Requester';
  const originTime = formatRelativeTime(ticket?.email_received_at || ticket?.created_at);

  return (
    <div className="surface-card p-5 sm:p-6">
      {/* Top Composer (matches thread-ui.jpg) */}
      {isWatcher ? (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/50 px-4 py-3 text-xs text-slate-500 dark:text-zinc-400">
          Watcher Mode (Read-Only): You can inspect conversations and history, but cannot post replies.
        </div>
      ) : isClosedLocked ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 p-4 text-xs text-slate-500 dark:text-zinc-400">
          <Lock className="h-4 w-4" />
          <span>This ticket is closed. An agent can reopen it if needed.</span>
        </div>
      ) : (
        <ThreadComposer
          placeholder="Add comment..."
          submitLabel="Submit"
          submittingLabel="Submitting..."
          mentionCandidates={mentionCandidates}
          onSubmit={({ message, files }) =>
            onCreateReply({ message, files, parentThread: null })
          }
        />
      )}

      {/* Divider */}
      <div className="my-5 border-t border-slate-200/80 dark:border-zinc-800" />

      {/* Comments Header Row */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Comments
          </h2>
          <span className="inline-flex items-center justify-center rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
            {commentCount}
          </span>
        </div>

        <div className="relative" ref={sortMenuRef}>
          <button
            type="button"
            onClick={() => setSortMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
            <span>{sortOrder === 'desc' ? 'Most recent' : 'Oldest first'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-150 ${
                sortMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {sortMenuOpen && (
            <div className="absolute right-0 mt-1 w-36 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1 shadow-popover z-20">
              {[
                { value: 'desc', label: 'Most recent' },
                { value: 'asc', label: 'Oldest first' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSortOrder(opt.value);
                    setSortMenuOpen(false);
                  }}
                  className={`flex w-full items-center rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    sortOrder === opt.value
                      ? 'bg-orange-50 text-[#EA580C] dark:bg-orange-950/50 dark:text-orange-300'
                      : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Threaded Comments Graph */}
      {threadTree.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400 dark:text-zinc-500">
          No comments yet. Start the thread above.
        </div>
      ) : isEmailOriginatedTicket ? (
        <div className="relative">
          {/* Origin Email Root Node */}
          <m.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: GRAPH_EASE }}
            className="relative flex items-center gap-3 pb-1"
          >
            <m.span
              aria-hidden="true"
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              transition={{ duration: 0.28, delay: 0.05, ease: GRAPH_EASE }}
              style={{ transformOrigin: 'top' }}
              className="pointer-events-none absolute left-[15px] top-8 bottom-0 w-px bg-sky-200 dark:bg-sky-800/70"
            />
            <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-50 dark:bg-sky-950/80 border border-sky-200 dark:border-sky-800 text-sky-600 dark:text-sky-400">
              <Mail className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate">
                {originAuthor}
              </span>
              <span className="inline-flex items-center rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800/70 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                Raised via Email
              </span>
              {originTime && (
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                  {originTime}
                </span>
              )}
            </div>
          </m.div>

          {/* Root Reply Branches connected to Origin Email */}
          <div>
            {threadTree.map((node, idx) => {
              const isLastBranch = idx === threadTree.length - 1;
              return (
                <div key={node.id} className="relative pt-4 pl-10">
                  <ThreadBranchConnector
                    isLastBranch={isLastBranch}
                    channel={node.channelMeta?.channel}
                    delay={Math.min(idx * 0.05, 0.25)}
                  />
                  <ThreadNode
                    node={node}
                    depth={1}
                    index={idx}
                    canReply={canReply}
                    replyingToId={replyingTo?.id ?? null}
                    onStartReply={(target) => setReplyingTo(target)}
                    onCancelReply={() => setReplyingTo(null)}
                    onSubmitNestedReply={handleNestedReplySubmit}
                    mentionCandidates={mentionCandidates}
                    newArrivalIds={newArrivalIds}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {threadTree.map((node, idx) => (
            <ThreadNode
              key={node.id}
              node={node}
              depth={0}
              index={idx}
              canReply={canReply}
              replyingToId={replyingTo?.id ?? null}
              onStartReply={(target) => setReplyingTo(target)}
              onCancelReply={() => setReplyingTo(null)}
              onSubmitNestedReply={handleNestedReplySubmit}
              mentionCandidates={mentionCandidates}
              newArrivalIds={newArrivalIds}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default TicketThreadSection;
