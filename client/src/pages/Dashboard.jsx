// // client/src/pages/Dashboard.jsx  (placeholder, we replace per role in the next days)
// import { useAuth } from '../context/AuthContext';

// export default function Dashboard({ title }) {
//   const { user, logout } = useAuth();

//   return (
//     <div className="min-h-screen bg-gray-50">
//       <header className="bg-white border-b px-6 py-4 flex items-center justify-between">
//         <h1 className="font-bold text-lg">TicketDesk</h1>
//         <div className="flex items-center gap-4 text-sm">
//           <span className="text-gray-600">
//             {user.name} <span className="ml-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{user.role}</span>
//           </span>
//           <button onClick={logout} className="text-red-600 hover:underline">
//             Logout
//           </button>
//         </div>
//       </header>
//       <main className="p-6">
//         <h2 className="text-xl font-semibold">{title}</h2>
//         <p className="text-gray-500 mt-2">Role-based routing works. Real screens come next.</p>
//       </main>
//     </div>
//   );
// }