// // client/src/pages/TicketDetail.jsx  (shared by customer, agent and admin)
// import { useCallback, useEffect, useRef, useState } from 'react';
// import { Link, useParams } from 'react-router-dom';
// import api from '../api/axios';
// import Layout from '../components/Layout';
// import { useAuth } from '../context/AuthContext';
// import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/Badges';

// const ACTION_LABEL = {
//   created: 'Ticket created',
//   status_changed: 'Status changed',
//   priority_changed: 'Priority changed',
//   assigned: 'Assigned to an agent',
// };

// export default function TicketDetail() {
//   const { id } = useParams();
//   const { user } = useAuth();
//   const isCustomer = user.role === 'customer';

//   const [ticket, setTicket] = useState(null);
//   const [history, setHistory] = useState([]);
//   const [messages, setMessages] = useState([]);
//   const [error, setError] = useState('');
//   const [loading, setLoading] = useState(true);

//   const [body, setBody] = useState('');
//   const [internal, setInternal] = useState(false);
//   const [sending, setSending] = useState(false);
//   const bottomRef = useRef(null);

//   const load = useCallback(async () => {
//     try {
//       const [t, m] = await Promise.all([api.get(`/tickets/${id}`), api.get(`/tickets/${id}/messages`)]);
//       setTicket(t.data.ticket);
//       setHistory(t.data.history);
//       setMessages(m.data.messages);
//       setError('');
//     } catch (err) {
//       setError(err.response?.status === 404 ? 'Ticket not found' : 'Could not load ticket');
//     } finally {
//       setLoading(false);
//     }
//   }, [id]);

//   useEffect(() => {
//     load();
//   }, [load]);

//   useEffect(() => {
//     bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
//   }, [messages.length]);

//   const send = async (e) => {
//     e.preventDefault();
//     if (!body.trim()) return;
//     setSending(true);
//     try {
//       await api.post(`/tickets/${id}/messages`, { body: body.trim(), is_internal: internal });
//       setBody('');
//       setInternal(false);
//       await load(); // refresh messages, status and history
//     } catch (err) {
//       alert(err.response?.data?.message || 'Could not send message');
//     } finally {
//       setSending(false);
//     }
//   };

//   const closeTicket = async () => {
//     if (!window.confirm('Close this ticket? You will not be able to reply afterwards.')) return;
//     try {
//       await api.post(`/tickets/${id}/close`);
//       await load();
//     } catch (err) {
//       alert(err.response?.data?.message || 'Could not close ticket');
//     }
//   };

//   const backTo = isCustomer ? '/customer' : user.role === 'agent' ? '/agent' : '/admin';
//   const isClosed = ticket?.status === 'closed';

//   if (loading)
//     return (
//       <Layout>
//         <p className="text-gray-500">Loading...</p>
//       </Layout>
//     );

//   if (error)
//     return (
//       <Layout>
//         <p className="text-red-600 mb-3">{error}</p>
//         <Link to={backTo} className="text-indigo-600">
//           ← Back
//         </Link>
//       </Layout>
//     );

//   const overdue = ticket.due_at && new Date(ticket.due_at) < new Date() && !['resolved', 'closed'].includes(ticket.status);

//   return (
//     <Layout>
//       <Link to={backTo} className="text-sm text-indigo-600">
//         ← Back to tickets
//       </Link>

//       <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-6">
//         {/* LEFT: conversation */}
//         <div className="lg:col-span-2 space-y-4">
//           <div className="bg-white rounded-xl shadow-sm border p-5">
//             <div className="flex flex-wrap items-center gap-2 mb-2">
//               <span className="text-gray-400">#{ticket.ticket_no}</span>
//               <StatusBadge status={ticket.status} />
//               <PriorityBadge priority={ticket.priority} />
//               {overdue && <OverdueBadge />}
//             </div>
//             <h1 className="text-xl font-semibold">{ticket.subject}</h1>
//             <p className="mt-3 text-gray-700 whitespace-pre-wrap">{ticket.description}</p>
//           </div>

//           <div className="space-y-3">
//             {messages.length === 0 && <p className="text-sm text-gray-500">No replies yet.</p>}
//             {messages.map((m) => {
//               const mine = m.sender_id === user.id;
//               return (
//                 <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
//                   <div
//                     className={`max-w-[80%] rounded-xl px-4 py-3 border ${
//                       m.is_internal
//                         ? 'bg-yellow-50 border-yellow-200'
//                         : mine
//                         ? 'bg-indigo-50 border-indigo-100'
//                         : 'bg-white'
//                     }`}
//                   >
//                     <div className="text-xs text-gray-500 mb-1">
//                       <span className="font-medium text-gray-700">{m.sender_name}</span>
//                       <span className="ml-1 capitalize">({m.sender_role})</span>
//                       {m.is_internal && <span className="ml-2 font-semibold text-yellow-700">Internal note</span>}
//                       <span className="ml-2">{new Date(m.created_at).toLocaleString()}</span>
//                     </div>
//                     <p className="whitespace-pre-wrap text-sm">{m.body}</p>
//                   </div>
//                 </div>
//               );
//             })}
//             <div ref={bottomRef} />
//           </div>

//           {isClosed ? (
//             <p className="text-sm text-gray-500 bg-gray-100 rounded-lg p-3">This ticket is closed.</p>
//           ) : (
//             <form onSubmit={send} className="bg-white rounded-xl shadow-sm border p-4 space-y-3">
//               <textarea
//                 rows={3}
//                 value={body}
//                 onChange={(e) => setBody(e.target.value)}
//                 placeholder={internal ? 'Write an internal note (customer cannot see this)...' : 'Write a reply...'}
//                 className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
//               />
//               <div className="flex items-center justify-between">
//                 {!isCustomer ? (
//                   <label className="flex items-center gap-2 text-sm text-gray-600">
//                     <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
//                     Internal note
//                   </label>
//                 ) : (
//                   <span />
//                 )}
//                 <button
//                   disabled={sending || !body.trim()}
//                   className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
//                 >
//                   {sending ? 'Sending...' : internal ? 'Add note' : 'Send reply'}
//                 </button>
//               </div>
//             </form>
//           )}
//         </div>

//         {/* RIGHT: details + history */}
//         <div className="space-y-4">
//           <div className="bg-white rounded-xl shadow-sm border p-5 text-sm space-y-3">
//             <h2 className="font-semibold">Details</h2>
//             <Row label="Category" value={ticket.category || 'Uncategorized'} />
//             <Row label="Customer" value={ticket.customer_name} />
//             <Row label="Agent" value={ticket.agent_name || 'Not assigned yet'} />
//             <Row label="Created" value={new Date(ticket.created_at).toLocaleString()} />
//             <Row label="SLA due" value={ticket.due_at ? new Date(ticket.due_at).toLocaleString() : '-'} />
//             {ticket.resolved_at && <Row label="Resolved" value={new Date(ticket.resolved_at).toLocaleString()} />}

//             {isCustomer && !isClosed && (
//               <button onClick={closeTicket} className="w-full border border-red-200 text-red-600 rounded-lg py-2 hover:bg-red-50">
//                 Close ticket
//               </button>
//             )}
//           </div>

//           <div className="bg-white rounded-xl shadow-sm border p-5 text-sm">
//             <h2 className="font-semibold mb-3">Activity</h2>
//             <ul className="space-y-3">
//               {history.map((h, i) => (
//                 <li key={i} className="border-l-2 border-indigo-200 pl-3">
//                   <p className="font-medium">{ACTION_LABEL[h.action] || h.action}</p>
//                   {h.action !== 'created' && h.action !== 'assigned' && (
//                     <p className="text-gray-600">
//                       {h.old_value} → {h.new_value}
//                     </p>
//                   )}
//                   <p className="text-xs text-gray-500">
//                     {h.actor || 'System'} · {new Date(h.created_at).toLocaleString()}
//                   </p>
//                 </li>
//               ))}
//             </ul>
//           </div>
//         </div>
//       </div>
//     </Layout>
//   );
// }

// function Row({ label, value }) {
//   return (
//     <div className="flex justify-between gap-3">
//       <span className="text-gray-500">{label}</span>
//       <span className="text-right font-medium">{value}</span>
//     </div>
//   );
// }