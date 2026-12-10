import {
  formatThreadAuthor,
  formatReplyMessage,
  parseThreadReplyMeta,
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
    });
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
