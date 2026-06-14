import { Server, Socket } from 'socket.io';
import pool from '../config/database';

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

interface UserSnippet {
  id: string;
  first_name: string;
  last_name: string;
  profile_picture?: string;
}

interface CursorEntry {
  eventId: string;
  x: number;
  y: number;
  user: UserSnippet;
}

// userId -> cursor position + identity
const activeCursors = new Map<string, CursorEntry>();

function floorplanRoom(eventId: string) {
  return `floorplan:${eventId}`;
}

async function getSeatsForTable(tableId: string) {
  const result = await pool.query(
    `SELECT ts.seat_index,
            json_build_object(
              'id',              u.id,
              'first_name',      u.first_name,
              'last_name',       u.last_name,
              'profile_picture', u.profile_picture
            ) AS user
     FROM table_seats ts
     JOIN users u ON u.id = ts.user_id
     WHERE ts.table_id = $1
     ORDER BY ts.seat_index`,
    [tableId]
  );
  return result.rows;
}

async function getUserSnippet(userId: string): Promise<UserSnippet> {
  const result = await pool.query(
    'SELECT id, first_name, last_name, profile_picture FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0] ?? { id: userId, first_name: '?', last_name: '' };
}

export const initializeFloorplanHandlers = (io: Server) => {
  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.userId;
    if (!userId) return;

    socket.on('floorplan:join', async (data: { eventId: string }) => {
      const { eventId } = data;
      const room = floorplanRoom(eventId);

      socket.join(room);

      // Load current seat state from DB for the initial snapshot
      try {
        const fpResult = await pool.query(
          'SELECT id FROM floor_plans WHERE event_id = $1',
          [eventId]
        );
        if (fpResult.rows.length === 0) {
          socket.emit('floorplan:state', { cursors: [], seats: [] });
          return;
        }

        const floorPlanId = fpResult.rows[0].id;
        const seatsResult = await pool.query(
          `SELECT ts.table_id AS "tableId",
                  ts.seat_index AS "seatIndex",
                  json_build_object(
                    'id',              u.id,
                    'first_name',      u.first_name,
                    'last_name',       u.last_name,
                    'profile_picture', u.profile_picture
                  ) AS user
           FROM table_seats ts
           JOIN round_tables rt ON rt.id = ts.table_id
           JOIN users u ON u.id = ts.user_id
           WHERE rt.floor_plan_id = $1`,
          [floorPlanId]
        );

        // Collect cursors currently in this event's room
        const cursors: (CursorEntry & { userId: string })[] = [];
        for (const [uid, entry] of activeCursors.entries()) {
          if (entry.eventId === eventId && uid !== userId) {
            cursors.push({ userId: uid, ...entry });
          }
        }

        socket.emit('floorplan:state', {
          cursors,
          seats: seatsResult.rows,
        });
      } catch (err) {
        console.error('floorplan:join error:', err);
      }
    });

    socket.on('floorplan:leave', (data: { eventId: string }) => {
      const { eventId } = data;
      socket.leave(floorplanRoom(eventId));

      if (activeCursors.get(userId)?.eventId === eventId) {
        activeCursors.delete(userId);
        io.to(floorplanRoom(eventId)).emit('floorplan:cursor-remove', { userId });
      }
    });

    socket.on(
      'floorplan:cursor-move',
      async (data: { eventId: string; x: number; y: number }) => {
        const { eventId, x, y } = data;

        // Lazy-load user snippet and cache it in the cursor entry
        let entry = activeCursors.get(userId);
        if (!entry || entry.eventId !== eventId) {
          const user = await getUserSnippet(userId);
          entry = { eventId, x, y, user };
        } else {
          entry = { ...entry, x, y };
        }
        activeCursors.set(userId, entry);

        socket.to(floorplanRoom(eventId)).emit('floorplan:cursor-move', {
          userId,
          x,
          y,
          user: entry.user,
        });
      }
    );

    socket.on(
      'floorplan:table-join',
      async (data: { eventId: string; tableId: string }) => {
        const { eventId, tableId } = data;

        try {
          // Get the floor plan id for this event
          const fpResult = await pool.query(
            'SELECT id FROM floor_plans WHERE event_id = $1',
            [eventId]
          );
          if (fpResult.rows.length === 0) return;
          const floorPlanId = fpResult.rows[0].id;

          // Remove user from any table in this floor plan first
          const oldSeat = await pool.query(
            `DELETE FROM table_seats
             WHERE user_id = $1
               AND table_id IN (
                 SELECT id FROM round_tables WHERE floor_plan_id = $2
               )
             RETURNING table_id`,
            [userId, floorPlanId]
          );

          // Notify old table if the user was seated elsewhere
          if (oldSeat.rows.length > 0) {
            const oldTableId: string = oldSeat.rows[0].table_id;
            if (oldTableId !== tableId) {
              const oldSeats = await getSeatsForTable(oldTableId);
              io.to(floorplanRoom(eventId)).emit('floorplan:seat-update', {
                tableId: oldTableId,
                seats: oldSeats,
              });
            }
          }

          // Find the first available seat index
          const occupiedResult = await pool.query(
            'SELECT seat_index FROM table_seats WHERE table_id = $1',
            [tableId]
          );
          const capacityResult = await pool.query(
            'SELECT capacity FROM round_tables WHERE id = $1',
            [tableId]
          );
          const capacity: number = capacityResult.rows[0]?.capacity ?? 8;
          const occupied = new Set<number>(
            occupiedResult.rows.map((r: { seat_index: number }) => r.seat_index)
          );
          let seatIndex = 0;
          while (occupied.has(seatIndex) && seatIndex < capacity) seatIndex++;

          if (seatIndex >= capacity) {
            socket.emit('floorplan:error', { message: 'Table is full' });
            return;
          }

          await pool.query(
            `INSERT INTO table_seats (table_id, user_id, seat_index)
             VALUES ($1, $2, $3)
             ON CONFLICT (table_id, user_id) DO UPDATE SET seat_index = $3`,
            [tableId, userId, seatIndex]
          );

          const newSeats = await getSeatsForTable(tableId);
          io.to(floorplanRoom(eventId)).emit('floorplan:seat-update', {
            tableId,
            seats: newSeats,
          });
        } catch (err) {
          console.error('floorplan:table-join error:', err);
        }
      }
    );

    socket.on(
      'floorplan:table-leave',
      async (data: { eventId: string; tableId: string }) => {
        const { eventId, tableId } = data;

        try {
          await pool.query(
            'DELETE FROM table_seats WHERE table_id = $1 AND user_id = $2',
            [tableId, userId]
          );
          const seats = await getSeatsForTable(tableId);
          io.to(floorplanRoom(eventId)).emit('floorplan:seat-update', {
            tableId,
            seats,
          });
        } catch (err) {
          console.error('floorplan:table-leave error:', err);
        }
      }
    );

    // Clean up cursor on disconnect
    socket.on('disconnect', () => {
      const entry = activeCursors.get(userId);
      if (entry) {
        activeCursors.delete(userId);
        io.to(floorplanRoom(entry.eventId)).emit('floorplan:cursor-remove', {
          userId,
        });
      }
    });
  });

  console.log('✅ Floor plan socket handlers initialized');
};

