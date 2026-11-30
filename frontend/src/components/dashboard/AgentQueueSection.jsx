import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Box,
  Typography,
  Paper,
  Tabs,
  Tab,
  Divider,
  Chip,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  useTheme,
} from '@mui/material';
import { AssignmentInd, Inbox, OpenInNew, PlaylistAddCheck } from '@mui/icons-material';
import { ticketService } from '../../services/ticket';
import { isInitialAgent } from '../../utils/roles';

const PRIORITY_COLORS = {
  high: { bg: '#fef2f2', text: '#dc2626', border: '#fecaca' },
  medium: { bg: '#fffbeb', text: '#d97706', border: '#fde68a' },
  low: { bg: '#ecfdf5', text: '#059669', border: '#a7f3d0' },
};

const STATUS_COLORS = {
  open: { bg: '#fffbeb', text: '#b45309' },
  'in-progress': { bg: '#ecfeff', text: '#0e7490' },
  resolved: { bg: '#ecfdf5', text: '#047857' },
  closed: { bg: '#f3f4f6', text: '#374151' },
  'not-applicable': { bg: '#f1f5f9', text: '#475569' },
};

const formatAge = (iso) => {
  if (!iso) return '—';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

const AgentQueueSection = ({ user, onTicketClaimed }) => {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === 'dark';
  const [activeTab, setActiveTab] = useState('assigned');
  const [assignedTickets, setAssignedTickets] = useState([]);
  const [availableTickets, setAvailableTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState(null);

  const initialAgent = isInitialAgent(user);

  const fetchQueues = useCallback(async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      const requests = [
        ticketService.getTicketsPaginated({ scope: 'assigned_to_me', page: 1, page_size: 50 }),
        ticketService.getTicketsPaginated({ scope: 'department_queue', page: 1, page_size: 50 }),
      ];
      if (initialAgent) {
        requests.push(
          ticketService.getTicketsPaginated({ scope: 'initial_triage', page: 1, page_size: 50 })
        );
      }
      const [assignedRes, deptQueueRes, initialRes] = await Promise.all(requests);
      setAssignedTickets(assignedRes?.tickets || []);

      const merged = [
        ...(deptQueueRes?.tickets || []),
        ...(initialRes?.tickets || []),
      ].filter((t) => !t?.assigned_to);
      const uniqueAvailable = Array.from(new Map(merged.map((t) => [t.id, t])).values());
      setAvailableTickets(uniqueAvailable);
    } catch (err) {
      console.error('Failed to load agent ticket queues:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id, initialAgent]);

  useEffect(() => {
    fetchQueues();
    const intervalId = setInterval(() => {
      fetchQueues();
    }, 30000);
    return () => clearInterval(intervalId);
  }, [fetchQueues]);

  const handleClaimTicket = async (ticket) => {
    try {
      setClaimingId(ticket.id);
      await ticketService.claimTicket(ticket.id);
      toast.success(`Ticket #${ticket.id} assigned to you`);
      await fetchQueues();
      if (onTicketClaimed) {
        onTicketClaimed(ticket.id);
      }
    } catch (err) {
      const msg = err?.detail || err?.message || 'Failed to self-assign ticket';
      toast.error(msg);
    } finally {
      setClaimingId(null);
    }
  };

  const shownTickets = activeTab === 'assigned' ? assignedTickets : availableTickets;

  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 2,
        overflow: 'hidden',
        mb: 4,
        border: `1px solid ${isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}`,
      }}
    >
      <Box
        sx={{
          px: 2.5,
          py: 2,
          bgcolor: isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.02)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            My Tickets &amp; Available Queue
          </Typography>
          <Typography variant="body2" color="text.secondary">
            View tickets assigned to you or pick up unassigned tickets from your {initialAgent ? 'Initial Triage / Department' : 'Department'} queue.
          </Typography>
        </Box>
        <Button
          component={Link}
          to={activeTab === 'assigned' ? '/tickets?scope=assigned_to_me' : '/tickets?scope=department_queue'}
          size="small"
          variant="outlined"
          endIcon={<OpenInNew fontSize="small" />}
          sx={{ textTransform: 'none', borderRadius: 1.5 }}
        >
          Open in Tickets
        </Button>
      </Box>

      <Divider />

      <Box sx={{ px: 2, borderBottom: `1px solid ${isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}` }}>
        <Tabs
          value={activeTab}
          onChange={(_, val) => setActiveTab(val)}
          textColor="primary"
          indicatorColor="primary"
        >
          <Tab
            value="assigned"
            icon={<AssignmentInd fontSize="small" />}
            iconPosition="start"
            label={`Assigned to Me (${assignedTickets.length})`}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          />
          <Tab
            value="available"
            icon={<Inbox fontSize="small" />}
            iconPosition="start"
            label={`Available to Pick Up (${availableTickets.length})`}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          />
        </Tabs>
      </Box>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </Box>
      ) : shownTickets.length === 0 ? (
        <Box sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {activeTab === 'assigned'
              ? 'No tickets are currently assigned to you. Switch to "Available to Pick Up" to claim an unassigned ticket.'
              : 'No unassigned tickets are currently waiting in your queue.'}
          </Typography>
        </Box>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: isDarkMode ? 'rgba(255,255,255,0.03)' : '#f8fafc' }}>
                <TableCell sx={{ fontWeight: 600 }}>Ticket</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Queue / Category</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Priority</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Created</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shownTickets.map((ticket) => {
                const prio = (ticket.priority || 'medium').toLowerCase();
                const prioStyle = PRIORITY_COLORS[prio] || PRIORITY_COLORS.medium;
                const statusName = (ticket.status?.name || 'open').toLowerCase();
                const stStyle = STATUS_COLORS[statusName] || STATUS_COLORS.open;
                const senderLabel = ticket.sender_email || ticket.created_by?.email || ticket.created_by?.name || '';

                return (
                  <TableRow key={ticket.id} hover>
                    <TableCell sx={{ maxWidth: 360 }}>
                      <Link
                        to={`/tickets/${ticket.id}`}
                        className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline block truncate"
                      >
                        #{ticket.id} &middot; {ticket.title}
                      </Link>
                      {senderLabel && (
                        <Typography variant="caption" color="text.secondary" noWrap display="block">
                          {senderLabel}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {ticket.department?.name || (ticket.routing_stage === 'initial_triage' ? 'Initial Support Group' : 'Unassigned')}
                        {ticket.team?.name ? ` • ${ticket.team.name}` : ''}
                      </Typography>
                      {ticket.category?.name && (
                        <Typography variant="caption" color="text.secondary">
                          {ticket.category.name}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Chip
                          label={prio.toUpperCase()}
                          size="small"
                          sx={{
                            height: 22,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            bgcolor: prioStyle.bg,
                            color: prioStyle.text,
                            border: `1px solid ${prioStyle.border}`,
                          }}
                        />
                        {ticket.is_delayed && (
                          <Chip
                            label="SLA BREACHED"
                            size="small"
                            sx={{
                              height: 20,
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              bgcolor: '#fef2f2',
                              color: '#b91c1c',
                            }}
                          />
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={ticket.status?.description || statusName}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          bgcolor: stStyle.bg,
                          color: stStyle.text,
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {formatAge(ticket.created_at)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: 'inline-flex', gap: 1 }}>
                        {activeTab === 'available' && (
                          <Button
                            size="small"
                            variant="contained"
                            color="primary"
                            startIcon={<PlaylistAddCheck fontSize="small" />}
                            disabled={claimingId === ticket.id}
                            onClick={() => handleClaimTicket(ticket)}
                            sx={{ textTransform: 'none', fontSize: '0.75rem', py: 0.35 }}
                          >
                            {claimingId === ticket.id ? 'Assigning...' : 'Assign to Me'}
                          </Button>
                        )}
                        <Button
                          component={Link}
                          to={`/tickets/${ticket.id}`}
                          size="small"
                          variant="outlined"
                          sx={{ textTransform: 'none', fontSize: '0.75rem', py: 0.35 }}
                        >
                          View
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Paper>
  );
};

export default AgentQueueSection;
