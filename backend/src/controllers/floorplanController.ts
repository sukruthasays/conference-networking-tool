import { Request, Response } from 'express';
import pool from '../config/database';

const TABLE_POSITIONS = [
  { label: 'Table 1', position_x: 200, position_y: 220 },
  { label: 'Table 2', position_x: 600, position_y: 220 },
  { label: 'Table 3', position_x: 1000, position_y: 220 },
  { label: 'Table 4', position_x: 200, position_y: 580 },
  { label: 'Table 5', position_x: 600, position_y: 580 },
  { label: 'Table 6', position_x: 1000, position_y: 580 },
];

export const getOrCreateFloorPlan = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { eventId } = req.params;

  try {
    // Try to get an existing floor plan
    let fpResult = await pool.query(
      'SELECT id, event_id, width, height FROM floor_plans WHERE event_id = $1',
      [eventId]
    );

    if (fpResult.rows.length === 0) {
      // Create floor plan and 6 tables in one transaction
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const newFp = await client.query(
          `INSERT INTO floor_plans (event_id) VALUES ($1)
           RETURNING id, event_id, width, height`,
          [eventId]
        );
        const floorPlanId = newFp.rows[0].id;

        for (const t of TABLE_POSITIONS) {
          await client.query(
            `INSERT INTO round_tables (floor_plan_id, label, position_x, position_y)
             VALUES ($1, $2, $3, $4)`,
            [floorPlanId, t.label, t.position_x, t.position_y]
          );
        }

        await client.query('COMMIT');
        fpResult = { rows: [newFp.rows[0]] } as typeof fpResult;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const fp = fpResult.rows[0];

    // Fetch tables with current seats
    const tablesResult = await pool.query(
      `SELECT
         rt.id,
         rt.label,
         rt.position_x,
         rt.position_y,
         rt.radius,
         rt.capacity,
         COALESCE(
           json_agg(
             json_build_object(
               'seat_index', ts.seat_index,
               'user', json_build_object(
                 'id',              u.id,
                 'first_name',      u.first_name,
                 'last_name',       u.last_name,
                 'profile_picture', u.profile_picture
               )
             ) ORDER BY ts.seat_index
           ) FILTER (WHERE ts.id IS NOT NULL),
           '[]'
         ) AS seats
       FROM round_tables rt
       LEFT JOIN table_seats ts ON ts.table_id = rt.id
       LEFT JOIN users u ON u.id = ts.user_id
       WHERE rt.floor_plan_id = $1
       GROUP BY rt.id
       ORDER BY rt.label`,
      [fp.id]
    );

    res.json({
      floorPlan: {
        id: fp.id,
        event_id: fp.event_id,
        width: fp.width,
        height: fp.height,
        tables: tablesResult.rows,
      },
    });
  } catch (error) {
    console.error('Get floor plan error:', error);
    res.status(500).json({ error: 'Failed to get floor plan' });
  }
};
