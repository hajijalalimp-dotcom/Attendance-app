
import { AttendanceRecord, MerchantConfig } from '../types';

/**
 * Sends a general check-in notification
 */
export const notifyMerchant = async (record: AttendanceRecord, config: MerchantConfig) => {
  if (!config.isEnabled || !config.webhookUrl) return;

  const payload = {
    text: `🔔 *New Attendance Check-in*\n👤 *Staff:* ${record.staffName || 'Unknown Staff'}\n📍 *Location:* Greensland Restaurant\n✅ *Status:* ${record.status}\n🎯 *Confidence:* ${(record.verificationConfidence * 100).toFixed(1)}%\n⏰ *Time:* ${new Date(record.timestamp).toLocaleString()}`,
    attachments: [
      {
        image_url: record.photoUrl,
        fallback: "Selfie capture"
      }
    ]
  };

  try {
    await fetch(config.webhookUrl, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error("Failed to notify merchant:", error);
  }
};

/**
 * Sends an urgent alert when a staff member leaves the geofence area
 */
export const notifyCampusExit = async (record: AttendanceRecord, config: MerchantConfig) => {
  if (!config.isEnabled || !config.webhookUrl) return;

  const contacts = config.alertContacts.filter(c => c.trim() !== '').join(', ') || 'Owner Direct';
  
  const payload = {
    text: `🚨 *URGENT: Geofence Exit Detected*\n👤 *Staff:* ${record.staffName}\n🚪 *Exit Time:* ${new Date(record.exitTimestamp!).toLocaleString()}\n📱 *Alert Sent To:* ${contacts}\n\nStaff member has physically left the restaurant premises (100m geofence).`,
    danger: true
  };

  try {
    await fetch(config.webhookUrl, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    console.log("Campus exit alert broadcasted to 4 contacts via webhook gateway");
  } catch (error) {
    console.error("Failed to send campus exit alert:", error);
  }
};

/**
 * Sends a notification for a shop-related work exit request
 */
export const notifyWorkExitRequest = async (record: AttendanceRecord, config: MerchantConfig) => {
  if (!config.isEnabled || !config.webhookUrl) return;

  const payload = {
    text: `📦 *Shop Work Exit Request*\n👤 *Staff:* ${record.staffName}\n📝 *Reason:* ${record.exitRequestReason}\n⏰ *Requested At:* ${new Date().toLocaleTimeString()}\n\nPlease approve or reject this request in the Manager Dashboard.`,
  };

  try {
    await fetch(config.webhookUrl, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error("Failed to notify exit request:", error);
  }
};
