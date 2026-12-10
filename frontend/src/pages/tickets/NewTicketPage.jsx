import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import NewTicketForm from '../../components/tickets/NewTicketForm';
import { ticketService } from '../../services/ticket';

const NewTicketPage = () => {
  const navigate = useNavigate();
  const [error, setError] = useState(null);

  const handleSubmit = async (newTicket) => {
    try {
      await ticketService.createTicket(newTicket);
      navigate('/tickets');
    } catch (err) {
      setError(err?.detail || err?.message || 'Failed to create ticket');
    }
  };

  return (
    <div className="px-4 py-4 sm:px-6 sm:py-6">
      {error && (
        <div className="mx-auto max-w-2xl mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <NewTicketForm
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tickets')}
      />
    </div>
  );
};

export default NewTicketPage;
