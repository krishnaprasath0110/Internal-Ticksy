import {
  formatThreadAuthor,
  formatReplyMessage,
  parseThreadReplyMeta,
  getThreadChannelMeta,
  buildThreadTree,
  parseFormattedSegments,
} from './threadTree';

describe('threadTree utilities', () => {
  test('formatReplyMessage and parseThreadReplyMeta round-trip parent linkage', () => {
    const parent = {
      id: 42,
      user: { name: 'Noah Pierre', email: 'noah@futurense.com' },
      message: 'Initial question',
      is_system: false,
    };

    const encoded = formatReplyMessage(parent, 'Here is the breakdown.');
    expect(encoded).toBe('Replying to @Noah Pierre (#42):\nHere is the breakdown.');

    const parsed = parseThreadReplyMeta({
      id: 43,
      message: encoded,
      is_system: false,
    });
    expect(parsed).toEqual({
      parentId: 42,
      replyToName: 'Noah Pierre',
      cleanMessage: 'Here is the breakdown.',
      emailFromLabel: null,
    });
  });

  test('parseThreadReplyMeta strips [Email reply from ...] prefix cleanly', () => {
    const parsed = parseThreadReplyMeta({
      id: 77,
      message: '[Email reply from Priya Sharma <priya@example.com>]\n\nStill seeing VPN error 412.',
      is_system: false,
      user: null,
    });

    expect(parsed).toEqual({
      parentId: null,
      replyToName: null,
      cleanMessage: 'Still seeing VPN error 412.',
      emailFromLabel: 'Priya Sharma <priya@example.com>',
    });
    expect(
      formatThreadAuthor({
        message: '[Email reply from Priya Sharma <priya@example.com>]\n\nStill seeing VPN error 412.',
      })
    ).toBe('Priya Sharma');
  });

  test('buildThreadTree auto-chains inbound email replies under preceding staff reply', () => {
    const ticket = {
      id: 101,
      sender_email: 'priya@example.com',
      sender_name: 'Priya Sharma',
    };
    const threads = [
      {
        id: 1,
        message: 'Please reset Cisco AnyConnect and reconnect.',
        created_at: '2026-12-10T08:05:00Z',
        is_system: false,
        user: { id: 20, name: 'Rahul', email: 'rahul@futurense.com', role: { name: 'agent' } },
      },
      {
        id: 2,
        message: '[Email reply from Priya Sharma <priya@example.com>]\n\nTried resetting, still error 412.',
        created_at: '2026-12-10T08:12:00Z',
        is_system: false,
        user: null,
      },
      {
        id: 3,
        message: 'Replying to @Priya Sharma (#2):\nRegenerating your VPN cert now.',
        created_at: '2026-12-10T08:20:00Z',
        is_system: false,
        user: { id: 20, name: 'Rahul', email: 'rahul@futurense.com', role: { name: 'agent' } },
      },
    ];

    const tree = buildThreadTree(threads, 'asc', { ticket });
    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe(1);
    expect(tree[0].channelMeta.channel).toBe('ticksy_to_email');
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children[0].id).toBe(2);
    expect(tree[0].children[0].autoLinked).toBe(true);
    expect(tree[0].children[0].cleanMessage).toBe('Tried resetting, still error 412.');
    expect(tree[0].children[0].channelMeta.channel).toBe('email_inbound');
    expect(tree[0].children[0].children).toHaveLength(1);
    expect(tree[0].children[0].children[0].id).toBe(3);
  });

  test('getThreadChannelMeta classifies system, email_inbound, ticksy_to_email, and ticksy_web', () => {
    const emailTicket = { id: 10, sender_email: 'user@example.com' };
    expect(getThreadChannelMeta({ is_system: true }, emailTicket).channel).toBe('system');
    expect(
      getThreadChannelMeta({ message: '[Email reply from user@example.com]\nHi', user: null }, emailTicket).channel
    ).toBe('email_inbound');
    expect(
      getThreadChannelMeta({ user: { role: { name: 'agent' } }, message: 'Checking' }, emailTicket).channel
    ).toBe('ticksy_to_email');
    expect(
      getThreadChannelMeta({ user: { role: { name: 'agent' } }, message: 'Internal note' }, { id: 11 }).channel
    ).toBe('ticksy_web');
  });

  test('buildThreadTree constructs nested hierarchy and sorts roots without reordering children', () => {
    const threads = [
      {
        id: 1,
        message: 'First root comment',
        created_at: '2026-12-10T08:00:00Z',
        is_system: false,
        user: { name: 'Noah Pierre' },
      },
      {
        id: 2,
        message: 'Replying to @Noah Pierre (#1):\nFirst child reply',
        created_at: '2026-12-10T08:10:00Z',
        is_system: false,
        user: { name: 'Skill Sprout' },
      },
      {
        id: 3,
        message: 'Replying to @Skill Sprout (#2):\nNested grandchild reply',
        created_at: '2026-12-10T08:15:00Z',
        is_system: false,
        user: { name: 'Noah Pierre' },
      },
      {
        id: 4,
        message: 'Second root comment',
        created_at: '2026-12-10T09:00:00Z',
        is_system: false,
        user: { name: 'Mollie Hall' },
      },
    ];

    const descTree = buildThreadTree(threads, 'desc');
    expect(descTree.map((n) => n.id)).toEqual([4, 1]);
    expect(descTree[1].children).toHaveLength(1);
    expect(descTree[1].children[0].id).toBe(2);
    expect(descTree[1].children[0].cleanMessage).toBe('First child reply');
    expect(descTree[1].children[0].children).toHaveLength(1);
    expect(descTree[1].children[0].children[0].id).toBe(3);

    const ascTree = buildThreadTree(threads, 'asc');
    expect(ascTree.map((n) => n.id)).toEqual([1, 4]);
  });

  test('buildThreadTree falls back to root when parent thread is missing', () => {
    const threads = [
      {
        id: 10,
        message: 'Replying to @Ghost User (#999):\nOrphan reply',
        created_at: '2026-12-10T10:00:00Z',
        is_system: false,
        user: { name: 'Agent A' },
      },
    ];

    const tree = buildThreadTree(threads, 'desc');
    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe(10);
    expect(tree[0].cleanMessage).toBe('Orphan reply');
  });

  test('formatThreadAuthor handles system, user, and email replies', () => {
    expect(formatThreadAuthor({ is_system: true })).toBe('System');
    expect(formatThreadAuthor({ user: { name: 'Aarav' } })).toBe('Aarav');
    expect(
      formatThreadAuthor({ message: '[Email reply from jane@example.com] Hello' })
    ).toBe('jane@example.com');
  });

  test('parseFormattedSegments tokenizes bold, italic, underline, and mentions', () => {
    const segments = parseFormattedSegments(
      'Hi @Noah Pierre please check **this**, *soon*, and __now__.'
    );
    expect(segments).toEqual([
      { type: 'text', value: 'Hi ' },
      { type: 'mention', value: '@Noah Pierre' },
      { type: 'text', value: ' please check ' },
      { type: 'bold', value: 'this' },
      { type: 'text', value: ', ' },
      { type: 'italic', value: 'soon' },
      { type: 'text', value: ', and ' },
      { type: 'underline', value: 'now' },
      { type: 'text', value: '.' },
    ]);
  });
});
