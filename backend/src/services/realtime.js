// Holds the Socket.IO instance + in-memory presence so REST controllers can emit events.
let io = null;
const online = new Map(); // userId -> socket count

const setIO = (instance) => { io = instance; };
const getIO = () => io;

function emitToUsers(userIds, event, payload, exceptUserId) {
  if (!io) return;
  for (const id of userIds) {
    const sid = id.toString();
    if (exceptUserId && sid === exceptUserId.toString()) continue;
    io.to(`user:${sid}`).emit(event, payload);
  }
}

const presence = {
  connect(userId) {
    const n = (online.get(userId) || 0) + 1;
    online.set(userId, n);
    return n === 1; // true if just became online
  },
  disconnect(userId) {
    const n = (online.get(userId) || 0) - 1;
    if (n <= 0) { online.delete(userId); return true; } // went offline
    online.set(userId, n);
    return false;
  },
  isOnline: (userId) => online.has(userId.toString()),
  filterOnline: (ids) => ids.map(String).filter((i) => online.has(i)),
};

module.exports = { setIO, getIO, emitToUsers, presence };
