import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const { user, token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const socketRef = useRef(null);

  // Socket server URL
  const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

  // Initialize socket connection
  useEffect(() => {
    if (isAuthenticated && token && user) {
      const socketInstance = io(SOCKET_URL, {
        auth: {
          token: token
        },
        autoConnect: true,
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 5,
        maxReconnectionAttempts: 5
      });

      socketRef.current = socketInstance;
      setSocket(socketInstance);

      // Connection event handlers
      socketInstance.on('connect', () => {
        console.log('Connected to socket server');
        setIsConnected(true);
      });

      socketInstance.on('disconnect', () => {
        console.log('Disconnected from socket server');
        setIsConnected(false);
      });

      socketInstance.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        setIsConnected(false);
      });

      // Report-related event handlers
      socketInstance.on('newReportUploaded', (data) => {
        console.log('New report uploaded:', data);
        
        // Only show notification to doctors and admins
        if (user.role === 'doctor' || user.role === 'admin') {
          const notification = {
            id: Date.now(),
            type: 'newReport',
            title: 'New Report Uploaded',
            message: `${data.patientName} - ${data.reportType}`,
            data: data,
            timestamp: new Date(),
            read: false
          };

          setNotifications(prev => [notification, ...prev.slice(0, 49)]); // Keep last 50

          toast.success(
            `New report uploaded: ${data.patientName}`,
            {
              duration: 5000,
              icon: '📄',
            }
          );
        }
      });

      socketInstance.on('newReportInterpreted', (data) => {
        console.log('Report interpreted:', data);
        
        // Show notification to doctors and admins
        if (user.role === 'doctor' || user.role === 'admin') {
          const notification = {
            id: Date.now(),
            type: 'interpretation',
            title: 'Report Interpreted',
            message: `${data.patientName} - ${data.urgencyLevel} priority`,
            data: data,
            timestamp: new Date(),
            read: false
          };

          setNotifications(prev => [notification, ...prev.slice(0, 49)]);

          // Different styling based on urgency
          const urgencyColors = {
            low: '🟢',
            medium: '🟡',
            high: '🟠',
            critical: '🔴'
          };

          toast.success(
            `Report interpreted: ${data.patientName} (${data.urgencyLevel})`,
            {
              duration: data.urgencyLevel === 'critical' ? 10000 : 5000,
              icon: urgencyColors[data.urgencyLevel] || '📊',
            }
          );

          // Play sound for critical reports
          if (data.urgencyLevel === 'critical') {
            playNotificationSound();
          }
        }
      });

      socketInstance.on('reportStatusUpdated', (data) => {
        console.log('Report status updated:', data);
        
        const notification = {
          id: Date.now(),
          type: 'statusUpdate',
          title: 'Report Status Updated',
          message: `${data.patientName} - ${data.status}`,
          data: data,
          timestamp: new Date(),
          read: false
        };

        setNotifications(prev => [notification, ...prev.slice(0, 49)]);
      });

      // User-related event handlers
      socketInstance.on('userStatusChanged', (data) => {
        console.log('User status changed:', data);
        
        if (user.role === 'admin') {
          toast.info(`User ${data.userName} is now ${data.status}`);
        }
      });

      // System notifications
      socketInstance.on('systemNotification', (data) => {
        console.log('System notification:', data);
        
        const notification = {
          id: Date.now(),
          type: 'system',
          title: 'System Notification',
          message: data.message,
          data: data,
          timestamp: new Date(),
          read: false
        };

        setNotifications(prev => [notification, ...prev.slice(0, 49)]);

        toast.info(data.message, {
          duration: 6000,
          icon: '🔔',
        });
      });

      return () => {
        socketInstance.disconnect();
        socketRef.current = null;
        setSocket(null);
        setIsConnected(false);
      };
    }
  }, [isAuthenticated, token, user, SOCKET_URL]);

  // Play notification sound for critical alerts
  const playNotificationSound = () => {
    try {
      const audio = new Audio('/sounds/notification.mp3');
      audio.volume = 0.5;
      audio.play().catch(e => {
        console.log('Could not play notification sound:', e);
      });
    } catch (error) {
      console.log('Notification sound not available:', error);
    }
  };

  // Mark notification as read
  const markNotificationAsRead = (notificationId) => {
    setNotifications(prev =>
      prev.map(notification =>
        notification.id === notificationId
          ? { ...notification, read: true }
          : notification
      )
    );
  };

  // Mark all notifications as read
  const markAllNotificationsAsRead = () => {
    setNotifications(prev =>
      prev.map(notification => ({ ...notification, read: true }))
    );
  };

  // Clear notification
  const clearNotification = (notificationId) => {
    setNotifications(prev =>
      prev.filter(notification => notification.id !== notificationId)
    );
  };

  // Clear all notifications
  const clearAllNotifications = () => {
    setNotifications([]);
  };

  // Get unread notification count
  const getUnreadCount = () => {
    return notifications.filter(notification => !notification.read).length;
  };

  // Emit custom events
  const emitEvent = (eventName, data) => {
    if (socket && isConnected) {
      socket.emit(eventName, data);
    }
  };

  // Join a room
  const joinRoom = (roomName) => {
    if (socket && isConnected) {
      socket.emit('joinRoom', roomName);
    }
  };

  // Leave a room
  const leaveRoom = (roomName) => {
    if (socket && isConnected) {
      socket.emit('leaveRoom', roomName);
    }
  };

  const value = {
    socket,
    isConnected,
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearNotification,
    clearAllNotifications,
    getUnreadCount,
    emitEvent,
    joinRoom,
    leaveRoom,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export default SocketContext;
