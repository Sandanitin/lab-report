import React from 'react';
import { motion } from 'framer-motion';
import { XMarkIcon, CheckIcon, TrashIcon } from '@heroicons/react/24/outline';
import { formatDistanceToNow } from 'date-fns';
import { useSocket } from '../context/SocketContext';
import clsx from 'clsx';

const NotificationPanel = ({ isOpen, onClose }) => {
  const {
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearNotification,
    clearAllNotifications,
    getUnreadCount,
  } = useSocket();

  const unreadCount = getUnreadCount();

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'newReport':
        return '📄';
      case 'interpretation':
        return '📊';
      case 'statusUpdate':
        return '🔄';
      case 'system':
        return '🔔';
      default:
        return '📌';
    }
  };

  const getNotificationColor = (type, urgencyLevel) => {
    if (type === 'interpretation') {
      switch (urgencyLevel) {
        case 'critical':
          return 'bg-red-50 border-red-200';
        case 'high':
          return 'bg-orange-50 border-orange-200';
        case 'medium':
          return 'bg-yellow-50 border-yellow-200';
        case 'low':
          return 'bg-green-50 border-green-200';
        default:
          return 'bg-blue-50 border-blue-200';
      }
    }
    return 'bg-blue-50 border-blue-200';
  };

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      className="fixed inset-y-0 right-0 z-50 w-96 overflow-y-auto bg-white shadow-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Notifications</h2>
          {unreadCount > 0 && (
            <p className="text-sm text-gray-500">{unreadCount} unread</p>
          )}
        </div>
        <button
          onClick={onClose}
          className="rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      </div>

      {/* Actions */}
      {notifications.length > 0 && (
        <div className="border-b border-gray-200 px-6 py-3">
          <div className="flex space-x-3">
            {unreadCount > 0 && (
              <button
                onClick={markAllNotificationsAsRead}
                className="flex items-center text-sm text-blue-600 hover:text-blue-800"
              >
                <CheckIcon className="mr-1 h-4 w-4" />
                Mark all read
              </button>
            )}
            <button
              onClick={clearAllNotifications}
              className="flex items-center text-sm text-red-600 hover:text-red-800"
            >
              <TrashIcon className="mr-1 h-4 w-4" />
              Clear all
            </button>
          </div>
        </div>
      )}

      {/* Notifications List */}
      <div className="divide-y divide-gray-200">
        {notifications.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="text-4xl mb-4">🔔</div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No notifications</h3>
            <p className="text-sm text-gray-500">You're all caught up!</p>
          </div>
        ) : (
          notifications.map((notification) => (
            <motion.div
              key={notification.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className={clsx(
                'px-6 py-4 hover:bg-gray-50 transition-colors duration-200',
                !notification.read && 'bg-blue-50'
              )}
            >
              <div className="flex items-start space-x-3">
                {/* Icon */}
                <div className="flex-shrink-0">
                  <span className="text-xl">
                    {getNotificationIcon(notification.type)}
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className={clsx(
                      'text-sm font-medium truncate',
                      notification.read ? 'text-gray-600' : 'text-gray-900'
                    )}>
                      {notification.title}
                    </p>
                    {!notification.read && (
                      <div className="ml-2 flex-shrink-0">
                        <div className="h-2 w-2 bg-blue-600 rounded-full" />
                      </div>
                    )}
                  </div>
                  
                  <p className={clsx(
                    'text-sm mt-1',
                    notification.read ? 'text-gray-400' : 'text-gray-600'
                  )}>
                    {notification.message}
                  </p>

                  {/* Urgency indicator for interpretation notifications */}
                  {notification.type === 'interpretation' && notification.data?.urgencyLevel && (
                    <div className={clsx(
                      'inline-flex items-center px-2 py-1 rounded-full text-xs font-medium mt-2',
                      getNotificationColor(notification.type, notification.data.urgencyLevel)
                    )}>
                      {notification.data.urgencyLevel.toUpperCase()} PRIORITY
                    </div>
                  )}

                  <div className="flex items-center justify-between mt-3">
                    <p className="text-xs text-gray-400">
                      {formatDistanceToNow(new Date(notification.timestamp), { addSuffix: true })}
                    </p>
                    
                    <div className="flex space-x-2">
                      {!notification.read && (
                        <button
                          onClick={() => markNotificationAsRead(notification.id)}
                          className="text-xs text-blue-600 hover:text-blue-800"
                        >
                          Mark read
                        </button>
                      )}
                      <button
                        onClick={() => clearNotification(notification.id)}
                        className="text-xs text-red-600 hover:text-red-800"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </motion.div>
  );
};

export default NotificationPanel;
