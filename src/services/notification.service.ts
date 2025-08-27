import { Op } from 'sequelize';
import { Notification } from '../models/notification.model';
import { Tournament } from '../models/tournament.model';
import { User } from '../models/user.model';
import { transporter } from '../lib/mailer';
import { io, userSocketMap } from '../index';

export class NotificationService {
  private static readonly NOTIFICATION_INTERVALS = [
    { hours: 24, label: '24 hours' },
    { hours: 1, label: '1 hour' },
    { minutes: 15, label: '15 minutes' },
    { minutes: 5, label: '5 minutes' }
  ];

  static async createTournamentNotifications(tournament: Tournament, registeredUserIds: number[]) {
    const startTime = new Date(tournament.startsAt);

    for (const userId of registeredUserIds) {
      for (const interval of this.NOTIFICATION_INTERVALS) {
        // const sendAt = new Date(startTime);
        const sendAt = startTime;
        if (interval.hours) {
          sendAt.setHours(sendAt.getHours() - interval.hours);
        }
        if (interval.minutes) {
          sendAt.setMinutes(sendAt.getMinutes() - interval.minutes);
        }

        const notification = await Notification.create({
          userId,
          type: 'tournament_reminder',
          title: `Tournament Reminder: ${tournament.name}`,
          body: `Your tournament "${tournament.name}" starts in ${interval.label}. Get ready!`,
          sendAt,
          isSent: false
        });
      }
    }
  }

  static async processNotifications() {
    const now = new Date();
    const pendingNotifications = await Notification.findAll({
      where: {
        isSent: false,
        sendAt: {
          [Op.gt]: now
        }
      },
      include: [{ model: User, as: 'user' }]
    });

    for (let notification of pendingNotifications as (Notification & { user: User })[]) {
      const now = new Date().getTime();
      const sendAt = notification.sendAt.getTime();
      if (now >= sendAt && now - sendAt <= 60000) {
        try {
          const user = notification.user;
          // Send email notification
          if (user?.email && (notification.type === 'tournament_reminder' || notification.type === 'system')) {
            await transporter.sendMail({
              to: user.email,
              subject: notification.title,
              text: notification.body,
              html: `
                <h2>${notification.title}</h2>
                <p>${notification.body}</p>
                <p>Log in to your account to view details.</p>
              `
            });
          }
          // Emit real-time notification if user is connected
          const socketId = userSocketMap.get(notification.userId);
          if (socketId) {
            io.to(socketId).emit('notification', notification.toJSON());
          }
          // Mark as sent
          await notification.update({ isSent: true });
        } catch (error) {
          console.error(`Failed to process notification ${notification.id}:`, error);
        }
      }
    }
  }

  static async getUserNotifications(userId: number, page = 1, limit = 10) {
    return await Notification.findAndCountAll({
      where: { userId },
      order: [['sendAt', 'DESC']],
      limit,
      offset: (page - 1) * limit
    });
  }

  static async markAsRead(notificationId: number, userId: number) {
    await Notification.update(
      { readAt: new Date() },
      { where: { id: notificationId, userId } }
    );
  }

  static async createAdminNotification(title: string, body: string, userId: number) {
    await Notification.create({
      userId,
      type: 'system',
      title,
      body,
      sendAt: new Date(),
      isSent: false
    });
  }

  static async createAdminNotificationForAll(title: string, body: string) {
    const users = await User.findAll({ attributes: ['id'] });
    for (const user of users) {
      await this.createAdminNotification(title, body, user.id);
    }
  }
} 