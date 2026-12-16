// client/src/pages/customer/TicketDetail.jsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../../api/axios';
import { useSocket } from '../../context/SocketContext';
import { PriorityBadge, StatusBadge, formatDate } from '../../components/Badges';

export default function TicketDetail() {
  const { id } = useParams();
  const [ticket, setTicket] = useState(null);
  const [history, setHistory] = useState([]);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [t, m] = await Promise.all([api.get(`/tickets/${id}`), api.get(`/tickets/${id}/messages`)]);
      setTicket(t.data.ticket);
      setHistory(t.data.history);
      setMessages(m.data.messages);
    } catch (err) {
      if (err.response?.status === 404) setNotFound(true);
      else setError('Could not load ticket');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates: join this ticket's room and refresh when something changes
  const socket = useSocket();
  useEffect(() => {
    if (!socket) return;
    const join = () => socket.emit('ticket:join', id);
    const refresh = (e) => {
      if (e.ticketId === id) load();
    };
    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('message:new', refresh);
    socket.on('ticket:updated', refresh);
    return () => {
      socket.emit('ticket:leave', id);
      socket.off('connect', join);
      socket.off('message:new', refresh);
      socket.off('ticket:updated', refresh);
    };
  }, [socket, id, load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setSending(true);
    setError('');
    try {
      await api.post(`/tickets/${id}/messages`, { body: reply.trim() });
      setReply('');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send reply');
    } finally {
      setSending(false);
    }
  };

  const closeTicket = async () => {
    if (!window.confirm('Close this ticket? You will not be able to reply after this.')) return;
    try {
      await api.post(`/tickets/${id}/close`);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not close ticket');
    }
  };

  if (loading) return <div className="text-gray-500">Loading...</div>;
  if (notFound)
    return (
      <div>
        <p className="text-gray-700 mb-3">Ticket not found.</p>
        <Link to="/customer" className="text-indigo-600">
          Back to tickets
        </Link>
      </div>
    );
  if (!ticket) return <div className="text-red-600">{error}</div>;

  const closed = ticket.status === 'closed';

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Left: ticket + thread */}
      <div className="lg:col-span-2 space-y-4">
        <Link to="/customer" className="text-sm text-indigo-600">
          ← Back to tickets
        </Link>

        <div className="bg-white border rounded-xl shadow-sm p-5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-lg font-semibold">
              <span className="text-gray-400 mr-2">#{ticket.ticket_no}</span>
              {ticket.subject}
            </h1>
            <StatusBadge status={ticket.status} />
          </div>
          <p className="text-xs text-gray-500 mt-1">Opened {formatDate(ticket.created_at)}</p>
          <p className="mt-4 whitespace-pre-wrap text-gray-800">{ticket.description}</p>
        </div>

        <div className="bg-white border rounded-xl shadow-sm p-5">
          <h2 className="font-semibold mb-4">Conversation</h2>

          {messages.length === 0 ? (
            <p className="text-sm text-gray-500">No replies yet. Our team will respond soon.</p>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => {
                const mine = m.sender_role === 'customer';
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-xl px-4 py-2 ${mine ? 'bg-indigo-600 text-white' : 'bg-gray-100'}`}>
                      <p className={`text-xs mb-1 ${mine ? 'text-indigo-100' : 'text-gray-500'}`}>
                        {mine ? 'You' : `${m.sender_name} (Support)`} · {formatDate(m.created_at)}
                      </p>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}

          {error && <div className="mt-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

          {closed ? (
            <p className="mt-4 text-sm text-gray-500">This ticket is closed.</p>
          ) : (
            <form onSubmit={send} className="mt-4">
              <textarea
                rows={3}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a reply..."
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex items-center justify-between mt-2">
                <button
                  type="button"
                  onClick={closeTicket}
                  className="text-sm text-gray-600 hover:text-red-600"
                >
                  Close ticket
                </button>
                <button
                  disabled={sending || !reply.trim()}
                  className="bg-indigo-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  {sending ? 'Sending...' : 'Send reply'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Right: details + history */}
      <div className="space-y-4">
        <div className="bg-white border rounded-xl shadow-sm p-5 text-sm space-y-3">
          <h2 className="font-semibold">Details</h2>
          <div className="flex justify-between">
            <span className="text-gray-500">Priority</span>
            <PriorityBadge priority={ticket.priority} />
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Category</span>
            <span>{ticket.category || '-'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Assigned to</span>
            <span>{ticket.agent_name || 'Not assigned yet'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Response due</span>
            <span>{ticket.due_at ? formatDate(ticket.due_at) : '-'}</span>
          </div>
        </div>

        <div className="bg-white border rounded-xl shadow-sm p-5 text-sm">
          <h2 className="font-semibold mb-3">History</h2>
          <ul className="space-y-3">
            {history.map((h, i) => (
              <li key={i} className="border-l-2 border-indigo-200 pl-3">
                <p className="capitalize">
                  {h.action.replace(/_/g, ' ')}
                  {h.new_value && h.action !== 'assigned' && <>: {h.new_value.replace(/_/g, ' ')}</>}
                </p>
                <p className="text-xs text-gray-500">
                  {h.actor || 'System'} · {formatDate(h.created_at)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}