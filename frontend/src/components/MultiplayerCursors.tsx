import React, { useEffect, useState, useRef } from 'react';

interface CursorData {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string;
}

export const MultiplayerCursors: React.FC<{ currentUser: any }> = ({ currentUser }) => {
  const [cursors, setCursors] = useState<Record<string, CursorData>>({});
  const ws = useRef<WebSocket | null>(null);
  const myId = useRef<string>(`user_${Math.random().toString(36).substr(2, 9)}`);
  
  // Assign a random color based on ID
  const myColor = useRef<string>(`hsl(${Math.floor(Math.random() * 360)}, 70%, 50%)`);

  useEffect(() => {
    const apiOrigin = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000') as string;
    const wsUrl = `${apiOrigin.replace(/^http/, 'ws')}/api/v1/pipelines/ws/jobs`; // Reusing jobs websocket for simplicity or a new one
    
    // In a real implementation we'd have a dedicated presence WebSocket endpoint, 
    // but for now we'll simulate cursor movements across local tabs using localStorage
    // or broadcast via the existing socket if the backend supports it.
    // For this E8 implementation we'll use a BroadcastChannel for local multiplayer 
    // demonstration (which works across tabs in the same browser).
    
    const channel = new BroadcastChannel('aegis_multiplayer_cursors');
    
    channel.onmessage = (event) => {
      const data = event.data;
      if (data.type === 'cursor_move' && data.id !== myId.current) {
        setCursors(prev => ({
          ...prev,
          [data.id]: data
        }));
      } else if (data.type === 'cursor_leave') {
        setCursors(prev => {
          const next = { ...prev };
          delete next[data.id];
          return next;
        });
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const payload = {
        type: 'cursor_move',
        id: myId.current,
        x: e.clientX,
        y: e.clientY,
        color: myColor.current,
        name: currentUser?.email?.split('@')[0] || 'Guest'
      };
      channel.postMessage(payload);
    };

    const handleMouseLeave = () => {
      channel.postMessage({ type: 'cursor_leave', id: myId.current });
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      channel.postMessage({ type: 'cursor_leave', id: myId.current });
      channel.close();
    };
  }, [currentUser]);

  return (
    <>
      {Object.values(cursors).map(cursor => (
        <div
          key={cursor.id}
          className="pointer-events-none fixed z-[9999] transition-transform duration-75 ease-linear will-change-transform"
          style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
        >
          {/* SVG Cursor Pointer */}
          <svg width="18" height="24" viewBox="0 0 18 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M2.50284 1.11899L16.2929 14.909C17.0706 15.6868 16.5204 17.016 15.4208 17.016H10.1585C9.72145 17.016 9.30896 17.2104 9.03456 17.5457L5.59079 21.7533C4.87222 22.6315 3.42168 22.1213 3.42168 20.985V2.19313C3.42168 1.03704 4.83296 0.472915 5.62145 1.30602L2.50284 1.11899Z" fill={cursor.color} stroke="white" strokeWidth="2" strokeLinejoin="round"/>
          </svg>
          
          {/* Name Badge */}
          <div 
            className="absolute left-4 top-4 px-2 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap shadow-md"
            style={{ backgroundColor: cursor.color }}
          >
            {cursor.name}
          </div>
        </div>
      ))}
    </>
  );
};
