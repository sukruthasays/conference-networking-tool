import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { floorplanService } from '../services/floorplan';
import type { FloorPlanData, RoundTable, CursorState, SeatState } from '../types/index';
import './FloorPlan.css';

const CURSOR_THROTTLE_MS = 40;
const AVATAR_RADIUS = 13;

// ─── Small sub-components ────────────────────────────────────────────────────

const Avatar: React.FC<{
  cx: number;
  cy: number;
  firstName: string;
  lastName: string;
  profilePicture?: string;
  size?: number;
}> = ({ cx, cy, firstName, lastName, profilePicture, size = AVATAR_RADIUS }) => {
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase();
  const colors = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6'];
  const colorIndex = (firstName.charCodeAt(0) + lastName.charCodeAt(0)) % colors.length;

  return (
    <g className="seated-avatar">
      {profilePicture ? (
        <>
          <defs>
            <clipPath id={`clip-${cx}-${cy}`}>
              <circle cx={cx} cy={cy} r={size} />
            </clipPath>
          </defs>
          <image
            href={profilePicture}
            x={cx - size}
            y={cy - size}
            width={size * 2}
            height={size * 2}
            clipPath={`url(#clip-${cx}-${cy})`}
          />
          <circle cx={cx} cy={cy} r={size} fill="none" stroke="#1e293b" strokeWidth={2} />
        </>
      ) : (
        <>
          <circle cx={cx} cy={cy} r={size} fill={colors[colorIndex]} />
          <text x={cx} y={cy} fontSize={size * 0.65} fontWeight="700" fill="#fff"
            textAnchor="middle" dominantBaseline="middle" style={{ pointerEvents: 'none' }}>
            {initials}
          </text>
        </>
      )}
    </g>
  );
};

// ─── Round table component ────────────────────────────────────────────────────

const Table: React.FC<{
  table: RoundTable;
  isMine: boolean;
  onJoin: (tableId: string) => void;
  onLeave: (tableId: string) => void;
  currentUserId: string;
}> = ({ table, isMine, onJoin, onLeave, currentUserId }) => {
  const { id, label, position_x: cx, position_y: cy, radius, capacity, seats } = table;
  const isFull = seats.length >= capacity && !isMine;

  const handleClick = () => {
    if (isMine) {
      onLeave(id);
    } else if (!isFull) {
      onJoin(id);
    }
  };

  // Position seated avatars evenly around the table edge
  const seatPositions = (seatIndex: number) => {
    const angle = ((2 * Math.PI) / capacity) * seatIndex - Math.PI / 2;
    return {
      x: cx + (radius + AVATAR_RADIUS + 6) * Math.cos(angle),
      y: cy + (radius + AVATAR_RADIUS + 6) * Math.sin(angle),
    };
  };

  return (
    <g className="table-group" onClick={handleClick}>
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        className={`table-circle${isMine ? ' mine' : ''}${isFull ? ' full' : ''}`}
      />
      <text x={cx} y={cy - 8} className={`table-label${isMine ? ' mine' : ''}`}>
        {label}
      </text>
      <text x={cx} y={cy + 10} className="seat-count">
        {seats.length}/{capacity}
      </text>

      {seats.map((seat) => {
        const pos = seatPositions(seat.seat_index);
        const isMe = seat.user.id === currentUserId;
        return (
          <g key={seat.user.id}>
            <Avatar
              cx={pos.x}
              cy={pos.y}
              firstName={seat.user.first_name}
              lastName={seat.user.last_name}
              profilePicture={seat.user.profile_picture}
              size={AVATAR_RADIUS}
            />
            {isMe && (
              <circle
                cx={pos.x}
                cy={pos.y}
                r={AVATAR_RADIUS + 3}
                fill="none"
                stroke="#60a5fa"
                strokeWidth={2}
                strokeDasharray="4 2"
              />
            )}
          </g>
        );
      })}
    </g>
  );
};

// ─── Cursor overlay component ─────────────────────────────────────────────────

const CursorOverlay: React.FC<{ cursor: CursorState }> = ({ cursor }) => {
  const { x, y, user } = cursor;
  const name = `${user.first_name} ${user.last_name}`;
  const nameWidth = name.length * 6.5 + 10;

  return (
    <g className="cursor-group" transform={`translate(${x}, ${y})`}>
      {user.profile_picture ? (
        <>
          <defs>
            <clipPath id={`cursor-clip-${cursor.userId}`}>
              <circle cx={0} cy={0} r={10} />
            </clipPath>
          </defs>
          <image
            href={user.profile_picture}
            x={-10} y={-10} width={20} height={20}
            clipPath={`url(#cursor-clip-${cursor.userId})`}
          />
          <circle cx={0} cy={0} r={10} className="cursor-avatar-ring" />
        </>
      ) : (
        <circle cx={0} cy={0} r={8} className="cursor-dot" />
      )}
      <rect
        x={12}
        y={-10}
        width={nameWidth}
        height={18}
        className="cursor-name-bg"
      />
      <text x={17} y={2} className="cursor-name">
        {name}
      </text>
    </g>
  );
};

// ─── Main page ────────────────────────────────────────────────────────────────

const FloorPlan: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, connected } = useSocket();

  const [floorPlan, setFloorPlan] = useState<FloorPlanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cursors, setCursors] = useState<Map<string, CursorState>>(new Map());
  const [seats, setSeats] = useState<Map<string, SeatState[]>>(new Map());
  const [myTableId, setMyTableId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const throttleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load floor plan via REST ────────────────────────────────────────────────
  useEffect(() => {
    if (!eventId) return;
    floorplanService.getFloorPlan(eventId)
      .then((fp) => {
        setFloorPlan(fp);
        // Seed seat state from REST snapshot
        const map = new Map<string, SeatState[]>();
        for (const table of fp.tables) {
          map.set(
            table.id,
            table.seats.map((s) => ({
              tableId: table.id,
              seatIndex: s.seat_index,
              user: s.user,
            }))
          );
          // Detect if I'm already seated
          if (user && table.seats.some((s) => s.user.id === user.id)) {
            setMyTableId(table.id);
          }
        }
        setSeats(map);
      })
      .catch(() => setError('Failed to load floor plan'))
      .finally(() => setLoading(false));
  }, [eventId, user]);

  // ── Socket wiring ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket || !connected || !floorPlan || !eventId) return;

    socket.emit('floorplan:join', { eventId });

    const onState = (data: {
      cursors: (CursorState & { userId: string })[];
      seats: (SeatState & { tableId: string })[];
    }) => {
      const cm = new Map<string, CursorState>();
      for (const c of data.cursors) cm.set(c.userId, c);
      setCursors(cm);

      // Merge socket seat snapshot on top of REST data
      setSeats((prev) => {
        const next = new Map(prev);
        for (const s of data.seats) {
          const list = next.get(s.tableId) ?? [];
          if (!list.some((e) => e.user.id === s.user.id)) {
            next.set(s.tableId, [...list, s]);
          }
        }
        return next;
      });
    };

    const onCursorMove = (data: CursorState & { userId: string }) => {
      if (data.userId === user?.id) return;
      setCursors((prev) => new Map(prev).set(data.userId, data));
    };

    const onCursorRemove = (data: { userId: string }) => {
      setCursors((prev) => {
        const next = new Map(prev);
        next.delete(data.userId);
        return next;
      });
    };

    const onSeatUpdate = (data: { tableId: string; seats: SeatState[] }) => {
      setSeats((prev) => new Map(prev).set(data.tableId, data.seats));
      // Keep myTableId in sync
      if (user) {
        const iAmHere = data.seats.some((s) => s.user.id === user.id);
        setMyTableId((prev) => {
          if (iAmHere) return data.tableId;
          if (prev === data.tableId && !iAmHere) return null;
          return prev;
        });
      }
    };

    socket.on('floorplan:state', onState);
    socket.on('floorplan:cursor-move', onCursorMove);
    socket.on('floorplan:cursor-remove', onCursorRemove);
    socket.on('floorplan:seat-update', onSeatUpdate);

    return () => {
      socket.emit('floorplan:leave', { eventId });
      socket.off('floorplan:state', onState);
      socket.off('floorplan:cursor-move', onCursorMove);
      socket.off('floorplan:cursor-remove', onCursorRemove);
      socket.off('floorplan:seat-update', onSeatUpdate);
    };
  }, [socket, connected, floorPlan, eventId, user]);

  // ── Mouse tracking ──────────────────────────────────────────────────────────
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!socket || !connected || !floorPlan || !svgRef.current || !eventId) return;
      if (throttleRef.current) return;

      throttleRef.current = setTimeout(() => {
        throttleRef.current = null;
      }, CURSOR_THROTTLE_MS);

      const rect = svgRef.current.getBoundingClientRect();
      const scaleX = floorPlan.width / rect.width;
      const scaleY = floorPlan.height / rect.height;
      const x = Math.round((e.clientX - rect.left) * scaleX);
      const y = Math.round((e.clientY - rect.top) * scaleY);

      socket.emit('floorplan:cursor-move', { eventId, x, y });
    },
    [socket, connected, floorPlan, eventId]
  );

  const handleMouseLeave = useCallback(() => {
    if (!socket || !eventId) return;
    socket.emit('floorplan:leave', { eventId });
    // Re-join so we stay subscribed but cursor disappears for others
    setTimeout(() => socket.emit('floorplan:join', { eventId }), 50);
  }, [socket, eventId]);

  // ── Table interactions ──────────────────────────────────────────────────────
  const handleJoin = useCallback(
    (tableId: string) => {
      if (!socket || !eventId) return;
      socket.emit('floorplan:table-join', { eventId, tableId });
    },
    [socket, eventId]
  );

  const handleLeave = useCallback(
    (tableId: string) => {
      if (!socket || !eventId) return;
      socket.emit('floorplan:table-leave', { eventId, tableId });
    },
    [socket, eventId]
  );

  // ── Merge REST tables with live seat state ─────────────────────────────────
  const tablesWithLiveSeats: RoundTable[] = (floorPlan?.tables ?? []).map((t) => ({
    ...t,
    seats: (seats.get(t.id) ?? []).map((s) => ({
      seat_index: s.seatIndex,
      user: s.user,
    })),
  }));

  // ── Render ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="floorplan-page">
        <div className="floorplan-loading">Loading floor plan…</div>
      </div>
    );
  }

  if (error || !floorPlan) {
    return (
      <div className="floorplan-page">
        <div className="floorplan-error">{error || 'Floor plan unavailable'}</div>
      </div>
    );
  }

  const { width, height } = floorPlan;

  // Grid spacing
  const gridCols = 6;
  const gridRows = 4;

  return (
    <div className="floorplan-page">
      <header className="floorplan-header">
        <div className="floorplan-header-left">
          <h1>Virtual Floor Plan</h1>
          <span className="header-meta">
            {connected ? '● Live' : '○ Reconnecting…'} ·{' '}
            {Array.from(cursors.keys()).length} other{' '}
            {Array.from(cursors.keys()).length === 1 ? 'person' : 'people'} here
          </span>
        </div>
        <div className="floorplan-header-right">
          <button className="btn-back" onClick={() => navigate('/events')}>
            ← Back to Events
          </button>
        </div>
      </header>

      <div className="floorplan-canvas-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="floorplan-svg"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          {/* Room background */}
          <rect x={0} y={0} width={width} height={height} className="room-bg" rx={12} />
          <rect x={0} y={0} width={width} height={height} className="room-border" rx={12} />

          {/* Subtle grid */}
          {Array.from({ length: gridCols - 1 }, (_, i) => (
            <line
              key={`v${i}`}
              x1={(width / gridCols) * (i + 1)}
              y1={0}
              x2={(width / gridCols) * (i + 1)}
              y2={height}
              className="grid-line"
            />
          ))}
          {Array.from({ length: gridRows - 1 }, (_, i) => (
            <line
              key={`h${i}`}
              x1={0}
              y1={(height / gridRows) * (i + 1)}
              x2={width}
              y2={(height / gridRows) * (i + 1)}
              className="grid-line"
            />
          ))}

          {/* Tables */}
          {tablesWithLiveSeats.map((table) => (
            <Table
              key={table.id}
              table={table}
              isMine={myTableId === table.id}
              onJoin={handleJoin}
              onLeave={handleLeave}
              currentUserId={user?.id ?? ''}
            />
          ))}

          {/* Other users' cursors */}
          {Array.from(cursors.values()).map((cursor) => (
            <CursorOverlay key={cursor.userId} cursor={cursor} />
          ))}
        </svg>
      </div>

      <div className="floorplan-legend">
        <div className="legend-item">
          <div className="legend-dot" style={{ background: '#3b82f6' }} />
          <span>Table — click to sit</span>
        </div>
        <div className="legend-item">
          <div className="legend-dot" style={{ background: '#60a5fa' }} />
          <span>Your table — click to leave</span>
        </div>
        <div className="legend-item">
          <div className="legend-dot" style={{ background: '#f59e0b' }} />
          <span>Other attendees (live cursor)</span>
        </div>
        <div className="legend-item">
          <div className="legend-dot" style={{ background: '#475569' }} />
          <span>Table full</span>
        </div>
      </div>
    </div>
  );
};

export default FloorPlan;
