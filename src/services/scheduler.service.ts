import { NotificationService } from './notification.service';

export class SchedulerService {
  private static notificationInterval: NodeJS.Timeout;

  static startNotificationScheduler() {
    // Check for notifications every minute
    this.notificationInterval = setInterval(async () => {
      try {
        await NotificationService.processNotifications();
      } catch (error) {
        console.error('Error processing notifications:', error);
      }
    }, 60000); // 1 minute
  }

  static stopNotificationScheduler() {
    if (this.notificationInterval) {
      clearInterval(this.notificationInterval);
    }
  }
} 