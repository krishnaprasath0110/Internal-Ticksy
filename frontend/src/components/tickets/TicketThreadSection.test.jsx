import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'framer-motion';
import TicketThreadSection from './TicketThreadSection';

jest.mock('../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const renderWithMotion = (ui) =>
  render(<LazyMotion features={domAnimation}>{ui}</LazyMotion>);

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

    renderWithMotion(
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

  test('renders origin anchor, Email -> Ticksy badge without flow guide or Sent via Email, and branch collapse', () => {
    const onCreateReply = jest.fn().mockResolvedValue(true);
    const emailThreads = [
      {
        id: 11,
        message: 'Please try clearing your browser cache.',
        created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
        is_system: false,
        user: {
          id: 20,
          name: 'Rahul Verma',
          email: 'rahul@futurense.com',
          role: { name: 'agent' },
        },
      },
      {
        id: 12,
        message: '[Email reply from Priya Sharma <priya@example.com>]\n\nDone, it works now!',
        created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
        is_system: false,
        user: null,
      },
    ];

    renderWithMotion(
      <TicketThreadSection
        threads={emailThreads}
        ticket={{
          id: 202,
          sender_name: 'Priya Sharma',
          sender_email: 'priya@example.com',
          created_at: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
        }}
        onCreateReply={onCreateReply}
      />
    );

    expect(screen.queryByLabelText('Email and Ticksy conversation flow')).not.toBeInTheDocument();
    expect(screen.queryByText('Sent via Email')).not.toBeInTheDocument();
    expect(screen.getByText('Raised via Email')).toBeInTheDocument();
    expect(screen.getByText('Email → Ticksy')).toBeInTheDocument();
    expect(screen.getByText('Done, it works now!')).toBeInTheDocument();
    expect(screen.queryByText(/\[Email reply from/i)).not.toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', { name: 'Hide 1 reply' });
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: 'Show 1 reply' })).toBeInTheDocument();
  });

  test('clicking Reply opens inline composer and passes parentThread to onCreateReply', async () => {
    const onCreateReply = jest.fn().mockResolvedValue(true);

    renderWithMotion(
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
