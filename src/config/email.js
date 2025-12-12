/**
 * Email Configuration
 * Nodemailer setup for sending emails via Gmail SMTP
 */

const nodemailer = require('nodemailer');

let transporter = null;

/**
 * Create email transporter
 */
const createTransporter = () => {
  if (transporter) {
    return transporter;
  }

  const host = process.env.EMAIL_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.EMAIL_PORT || '587', 10);
  const secure = process.env.EMAIL_SECURE === 'true';
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!user || !pass) {
    console.warn('⚠️  Email credentials not configured. Email sending disabled.');
    return null;
  }

  transporter = nodemailer.createTransport({
    host: host,
    port: port,
    secure: secure, // true for 465, false for other ports
    auth: {
      user: user,
      pass: pass,
    },
    // Pool configuration for better performance
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    // Timeout settings
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });

  return transporter;
};

/**
 * Get email transporter
 */
const getTransporter = () => {
  if (!transporter) {
    return createTransporter();
  }
  return transporter;
};

/**
 * Verify email configuration
 */
const verifyEmailConfig = async () => {
  const transport = getTransporter();

  if (!transport) {
    console.log('📧 Email transporter not configured');
    return false;
  }

  try {
    await transport.verify();
    console.log('✅ Email configuration verified');
    return true;
  } catch (error) {
    console.error('❌ Email configuration error:', error.message);
    return false;
  }
};

/**
 * Send email
 * @param {object} options - Email options
 * @param {string} options.to - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.text - Plain text content
 * @param {string} options.html - HTML content
 * @param {array} options.attachments - Optional attachments
 */
const sendEmail = async (options) => {
  const transport = getTransporter();

  if (!transport) {
    console.warn('⚠️  Email not sent: transporter not configured');
    return { success: false, error: 'Email transporter not configured' };
  }

  const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER;

  const mailOptions = {
    from: fromAddress,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
    attachments: options.attachments || [],
  };

  try {
    const info = await transport.sendMail(mailOptions);

    console.log(`📧 Email sent: ${info.messageId}`);

    return {
      success: true,
      messageId: info.messageId,
      response: info.response,
    };
  } catch (error) {
    console.error('❌ Email send error:', error.message);

    return {
      success: false,
      error: error.message,
    };
  }
};

/**
 * Send email to multiple recipients
 * @param {array} recipients - Array of email addresses
 * @param {string} subject - Email subject
 * @param {string} text - Plain text content
 * @param {string} html - HTML content
 */
const sendBulkEmail = async (recipients, subject, text, html) => {
  const results = [];

  for (const recipient of recipients) {
    const result = await sendEmail({
      to: recipient,
      subject,
      text,
      html,
    });

    results.push({
      recipient,
      ...result,
    });

    // Small delay between emails to avoid rate limiting
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return results;
};

/**
 * Close transporter connection
 */
const closeTransporter = () => {
  if (transporter) {
    transporter.close();
    transporter = null;
    console.log('📧 Email transporter closed');
  }
};

// Email template helpers
const emailTemplates = {
  /**
   * Generate welcome email HTML
   */
  welcome: (name, portalUrl) => ({
    subject: 'Welcome to SONOMED',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">Welcome to SONOMED</h1>
        </div>
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <p>Dear <strong>${name}</strong>,</p>
          <p>Welcome to SONOMED Education Management System! Your account has been successfully created.</p>
          <p>You can now access your portal and start your journey in sonography education.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${portalUrl}" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">Access Your Portal</a>
          </div>
          <p>If you have any questions, please don't hesitate to contact us.</p>
          <p>Best regards,<br>The SONOMED Team</p>
        </div>
      </body>
      </html>
    `,
    text: `Dear ${name},\n\nWelcome to SONOMED Education Management System! Your account has been successfully created.\n\nYou can access your portal at: ${portalUrl}\n\nBest regards,\nThe SONOMED Team`,
  }),

  /**
   * Generate password reset email HTML
   */
  passwordReset: (name, resetLink, expiryMinutes = 30) => ({
    subject: 'Password Reset Request - SONOMED',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">Password Reset</h1>
        </div>
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <p>Dear <strong>${name}</strong>,</p>
          <p>We received a request to reset your password. Click the button below to create a new password:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetLink}" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">Reset Password</a>
          </div>
          <p style="color: #666; font-size: 14px;">This link will expire in ${expiryMinutes} minutes.</p>
          <p style="color: #666; font-size: 14px;">If you didn't request this password reset, please ignore this email or contact support if you have concerns.</p>
          <p>Best regards,<br>The SONOMED Team</p>
        </div>
      </body>
      </html>
    `,
    text: `Dear ${name},\n\nWe received a request to reset your password.\n\nClick here to reset: ${resetLink}\n\nThis link will expire in ${expiryMinutes} minutes.\n\nIf you didn't request this, please ignore this email.\n\nBest regards,\nThe SONOMED Team`,
  }),

  /**
   * Generate payment reminder email HTML
   */
  paymentReminder: (name, amount, dueDate, portalUrl) => ({
    subject: 'Payment Reminder - SONOMED',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">Payment Reminder</h1>
        </div>
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <p>Dear <strong>${name}</strong>,</p>
          <p>This is a friendly reminder that your payment is due:</p>
          <div style="background: white; padding: 20px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #f5576c;">
            <p style="margin: 0;"><strong>Amount Due:</strong> ₹${amount.toLocaleString()}</p>
            <p style="margin: 10px 0 0;"><strong>Due Date:</strong> ${dueDate}</p>
          </div>
          <p>Please ensure timely payment to avoid any late fees.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${portalUrl}" style="background: #f5576c; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">View Payment Details</a>
          </div>
          <p>Best regards,<br>The SONOMED Accounts Team</p>
        </div>
      </body>
      </html>
    `,
    text: `Dear ${name},\n\nThis is a friendly reminder that your payment is due:\n\nAmount: ₹${amount.toLocaleString()}\nDue Date: ${dueDate}\n\nPlease ensure timely payment to avoid any late fees.\n\nBest regards,\nThe SONOMED Accounts Team`,
  }),

  /**
   * Generate 2FA setup email HTML
   */
  twoFactorSetup: (name) => ({
    subject: '2FA Successfully Enabled - SONOMED',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0;">2FA Enabled</h1>
        </div>
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
          <p>Dear <strong>${name}</strong>,</p>
          <p>Two-Factor Authentication has been successfully enabled on your SONOMED account.</p>
          <p>Your account is now more secure. You will need to enter a verification code from your authenticator app each time you log in.</p>
          <div style="background: #fff3cd; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <p style="margin: 0; color: #856404;"><strong>Important:</strong> Keep your backup codes in a safe place. You'll need them if you lose access to your authenticator app.</p>
          </div>
          <p>Best regards,<br>The SONOMED Team</p>
        </div>
      </body>
      </html>
    `,
    text: `Dear ${name},\n\nTwo-Factor Authentication has been successfully enabled on your SONOMED account.\n\nYour account is now more secure.\n\nImportant: Keep your backup codes in a safe place.\n\nBest regards,\nThe SONOMED Team`,
  }),
};

module.exports = {
  createTransporter,
  getTransporter,
  verifyEmailConfig,
  sendEmail,
  sendBulkEmail,
  closeTransporter,
  emailTemplates,
};
