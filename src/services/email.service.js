/**
 * Email Service
 * Handles sending emails using Nodemailer
 */

const { sendEmail, sendBulkEmail, emailTemplates } = require('../config/email');

/**
 * Send welcome email to new user
 * @param {Object} user - User object
 * @param {string} portalUrl - URL to the user's portal
 */
const sendWelcomeEmail = async (user, portalUrl) => {
  const template = emailTemplates.welcome(user.name, portalUrl);
  
  return sendEmail({
    to: user.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
};

/**
 * Send password reset email
 * @param {Object} user - User object
 * @param {string} resetToken - Password reset token
 */
const sendPasswordResetEmail = async (user, resetToken) => {
  const resetUrl = `${process.env.STUDENT_PORTAL_URL}/reset-password?token=${resetToken}`;
  const template = emailTemplates.passwordReset(user.name, resetUrl, 30);
  
  return sendEmail({
    to: user.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
};

/**
 * Send password changed notification
 * @param {Object} user - User object
 */
const sendPasswordChangedEmail = async (user) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">Password Changed</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Dear <strong>${user.name}</strong>,</p>
        <p>Your password has been successfully changed.</p>
        <p>If you did not make this change, please contact support immediately and secure your account.</p>
        <p>Best regards,<br>The SONOMED Team</p>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Password Changed - SONOMED',
    html,
    text: `Dear ${user.name}, Your password has been successfully changed. If you did not make this change, please contact support immediately.`,
  });
};

/**
 * Send 2FA enabled notification
 * @param {Object} user - User object
 */
const send2FAEnabledEmail = async (user) => {
  const template = emailTemplates.twoFactorSetup(user.name);
  
  return sendEmail({
    to: user.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
};

/**
 * Send 2FA disabled notification
 * @param {Object} user - User object
 */
const send2FADisabledEmail = async (user) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">2FA Disabled</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Dear <strong>${user.name}</strong>,</p>
        <p>Two-Factor Authentication has been disabled on your SONOMED account.</p>
        <div style="background: #fff3cd; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 0; color: #856404;"><strong>Warning:</strong> Your account is now less secure. We recommend re-enabling 2FA as soon as possible.</p>
        </div>
        <p>If you did not make this change, please secure your account immediately.</p>
        <p>Best regards,<br>The SONOMED Team</p>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: user.email,
    subject: '2FA Disabled - SONOMED',
    html,
    text: `Dear ${user.name}, Two-Factor Authentication has been disabled on your account. If you did not make this change, please secure your account immediately.`,
  });
};

/**
 * Send payment reminder email
 * @param {Object} user - User object
 * @param {number} amount - Amount due
 * @param {string} dueDate - Due date string
 */
const sendPaymentReminderEmail = async (user, amount, dueDate) => {
  const portalUrl = process.env.STUDENT_PORTAL_URL;
  const template = emailTemplates.paymentReminder(user.name, amount, dueDate, portalUrl);
  
  return sendEmail({
    to: user.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
};

/**
 * Send payment received confirmation
 * @param {Object} user - User object
 * @param {number} amount - Amount paid
 * @param {string} transactionRef - Transaction reference
 */
const sendPaymentReceivedEmail = async (user, amount, transactionRef) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">Payment Received</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Dear <strong>${user.name}</strong>,</p>
        <p>We have received your payment. Thank you!</p>
        <div style="background: white; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #38ef7d;">
          <p style="margin: 0;"><strong>Amount Paid:</strong> ₹${amount.toLocaleString()}</p>
          ${transactionRef ? `<p style="margin: 10px 0 0;"><strong>Reference:</strong> ${transactionRef}</p>` : ''}
          <p style="margin: 10px 0 0;"><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
        </div>
        <p>Best regards,<br>The SONOMED Accounts Team</p>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Payment Received - SONOMED',
    html,
    text: `Dear ${user.name}, We have received your payment of ₹${amount.toLocaleString()}. Thank you!`,
  });
};

/**
 * Send leave request status update
 * @param {Object} user - User object
 * @param {string} status - approved/rejected
 * @param {string} remarks - Reviewer remarks
 */
const sendLeaveStatusEmail = async (user, status, remarks = '') => {
  const isApproved = status === 'approved';
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, ${isApproved ? '#11998e, #38ef7d' : '#f093fb, #f5576c'}); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">Leave Request ${isApproved ? 'Approved' : 'Rejected'}</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Dear <strong>${user.name}</strong>,</p>
        <p>Your leave request has been <strong>${status}</strong>.</p>
        ${remarks ? `<div style="background: white; padding: 15px; border-radius: 5px; margin: 20px 0;"><p style="margin: 0;"><strong>Remarks:</strong> ${remarks}</p></div>` : ''}
        <p>Best regards,<br>The SONOMED Team</p>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: user.email,
    subject: `Leave Request ${status.charAt(0).toUpperCase() + status.slice(1)} - SONOMED`,
    html,
    text: `Dear ${user.name}, Your leave request has been ${status}. ${remarks ? `Remarks: ${remarks}` : ''}`,
  });
};

/**
 * Send new study material notification
 * @param {string[]} emails - Array of recipient emails
 * @param {string} materialTitle - Material title
 * @param {string} uploadedBy - Uploader name
 */
const sendNewMaterialNotification = async (emails, materialTitle, uploadedBy) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">New Study Material</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Hello,</p>
        <p>New study material has been uploaded:</p>
        <div style="background: white; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #667eea;">
          <p style="margin: 0;"><strong>Title:</strong> ${materialTitle}</p>
          <p style="margin: 10px 0 0;"><strong>Uploaded by:</strong> ${uploadedBy}</p>
        </div>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${process.env.STUDENT_PORTAL_URL}/materials" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">View Material</a>
        </div>
        <p>Best regards,<br>The SONOMED Team</p>
      </div>
    </body>
    </html>
  `;

  return sendBulkEmail(
    emails,
    'New Study Material Available - SONOMED',
    `New study material "${materialTitle}" has been uploaded by ${uploadedBy}.`,
    html
  );
};

/**
 * Send account locked notification
 * @param {Object} user - User object
 * @param {Date} lockUntil - Lock expiry time
 */
const sendAccountLockedEmail = async (user, lockUntil) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">Account Locked</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Dear <strong>${user.name}</strong>,</p>
        <p>Your account has been temporarily locked due to multiple failed login attempts.</p>
        <div style="background: #fff3cd; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 0; color: #856404;"><strong>Locked until:</strong> ${new Date(lockUntil).toLocaleString()}</p>
        </div>
        <p>If this wasn't you, please reset your password immediately after the lock expires.</p>
        <p>Best regards,<br>The SONOMED Team</p>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: user.email,
    subject: 'Account Locked - SONOMED',
    html,
    text: `Dear ${user.name}, Your account has been temporarily locked due to multiple failed login attempts. Locked until: ${new Date(lockUntil).toLocaleString()}`,
  });
};

/**
 * Send class cancelled notification
 * @param {string[]} emails - Array of recipient emails
 * @param {string} batchName - Batch name
 * @param {string} date - Cancelled date
 * @param {string} reason - Cancellation reason
 */
const sendClassCancelledEmail = async (emails, batchName, date, reason = '') => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0;">Class Cancelled</h1>
      </div>
      <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
        <p>Hello,</p>
        <p>We regret to inform you that the class has been cancelled:</p>
        <div style="background: white; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #f5576c;">
          <p style="margin: 0;"><strong>Batch:</strong> ${batchName}</p>
          <p style="margin: 10px 0 0;"><strong>Date:</strong> ${date}</p>
          ${reason ? `<p style="margin: 10px 0 0;"><strong>Reason:</strong> ${reason}</p>` : ''}
        </div>
        <p>We apologize for any inconvenience.</p>
        <p>Best regards,<br>The SONOMED Team</p>
      </div>
    </body>
    </html>
  `;

  return sendBulkEmail(
    emails,
    'Class Cancelled - SONOMED',
    `Class for ${batchName} on ${date} has been cancelled. ${reason ? `Reason: ${reason}` : ''}`,
    html
  );
};

module.exports = {
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
  send2FAEnabledEmail,
  send2FADisabledEmail,
  sendPaymentReminderEmail,
  sendPaymentReceivedEmail,
  sendLeaveStatusEmail,
  sendNewMaterialNotification,
  sendAccountLockedEmail,
  sendClassCancelledEmail,
};
