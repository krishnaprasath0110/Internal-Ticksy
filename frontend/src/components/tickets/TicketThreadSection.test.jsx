import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import TicketThreadSection from './TicketThreadSection';

jest.mock('../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

describe('TicketThreadSection', () => {
  const sampleThreads = [
    {
      id: 1,
      message: 'Parent ticket question',
      created_at: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
      is_system: false,
      user: { id: 10, name: 'Noah Pierre', email: 'noah@futurense.com' },
    },
    {
      id: 2,
      message: 'Replying to @Noah Pierre (#1):\nNested agent response',
      created_at: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
      is_system: false,
      user: {
        id: 20,
        name: 'Skill Sprout',
        email: 'support@futurense.com',
        role: { name: 'agent' },
      },
    },
    {
      id: 3,
      message: 'Ticket routed to Support Department',
      created_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      is_system: true,
    },
  ];

  test('renders top composer, comment count, sort control, and nested replies', () => {
    const onCreateReply = jest.fn().mockResolvedValue(true);

    render(
      <TicketThreadSection
        threads={sampleThreads}
        ticket={{ id: 101, created_by: { id: 10, name: 'Noah Pierre', email: 'noah@futurense.com' } }}
        onCreateReply={onCreateReply}
      />
    );

    expect(screen.getByPlaceholderText('Add comment...')).toBeInTheDocument();
    expect(screen.getByText('Comments')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Most recent')).toBeInTheDocument();

    expect(screen.getByText('Parent ticket question')).toBeInTheDocument();
    expect(screen.getByText('Nested agent response')).toBeInTheDocument();
    expect(screen.getByText('Ticket routed to Support Department')).toBeInTheDocument();
  });

  test('clicking Reply opens inline composer and passes parentThread to onCreateReply', async () => {
    const onCreateReply = jest.fn().mockResolvedValue(true);

    render(
      <TicketThreadSection
        threads={sampleThreads}
        ticket={{ id: 101 }}
        onCreateReply={onCreateReply}
      />
    );

    const replyButtons = screen.getAllByRole('button', { name: 'Reply' });
    fireEvent.click(replyButtons[0]);

    const inlineInput = screen.getByPlaceholderText('Reply to Noah Pierre...');
    fireEvent.change(inlineInput, { target: { value: 'Got it, thanks!' } });

    const inlineForm = inlineInput.closest('form');
    const submitReplyBtn = within(inlineForm).getByRole('button', { name: 'Reply' });
    fireEvent.click(submitReplyBtn);

    await waitFor(() => {
      expect(onCreateReply).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Got it, thanks!',
          parentThread: expect.objectContaining({ id: 1 }),
        })
      );
      expect(
        screen.queryByPlaceholderText('Reply to Noah Pierre...')
      ).not.toBeInTheDocument();
    });
  });
});
