import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcrypt';
import axios from 'axios';

const router = express.Router();

// Helper to read latest env values at runtime (since dotenv is loaded in server.js)
const getEmailConfig = () => {
  return {
    apiKey: process.env.RESEND_API_KEY,
    fromEmail: process.env.RESEND_FROM_EMAIL || 'noreply@noreply.arawa.biz.id',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  };
};

async function sendPasswordResetEmail(toEmail, username, resetUrl) {
  const { apiKey, fromEmail } = getEmailConfig();

  if (!apiKey) {
    console.error('RESEND_API_KEY is not set. Cannot send reset email.');
    throw new Error('Email service is not configured');
  }

  await axios.post(
    'https://api.resend.com/emails',
    {
      from: fromEmail,
      to: toEmail,
      subject: 'Reset your Mineral Farm password',
      html: `
        <p>Hi ${username},</p>
        <p>You requested to reset your password for Mineral Farm Manager.</p>
        <p>Click the button below to set a new password:</p>
        <p>
          <a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:6px;">
            Reset Password
          </a>
        </p>
        <p>If you did not request this, you can safely ignore this email.</p>
        <p style="font-size:12px;color:#6b7280;">This link will expire in 1 hour.</p>
      `,
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    }
  );
}

// Get all users
router.get('/', async (req, res) => {
  try {
    const users = await query('SELECT * FROM users ORDER BY created_at DESC');
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get user by ID
router.get('/:id', async (req, res) => {
  try {
    const [user] = await query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create user
router.post('/', async (req, res) => {
  try {
    const {
      username,
      email,
      password,
      discord_id,
      discordId,
      ucp_name,
      ucpName,
      forum_username,
      forumUsername,
      forum_profile_link,
      forumProfileLink,
      role,
      about,
      avatar_url,
      avatarUrl
    } = req.body;

    const id = uuidv4();
    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

    await query(
      `INSERT INTO users (id, username, email, password, discord_id, ucp_name, forum_username, forum_profile_link, role, about, avatar_url) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        username ?? null,
        email ?? null,
        hashedPassword ?? null,
        discord_id ?? discordId ?? null,
        ucp_name ?? ucpName ?? null,
        forum_username ?? forumUsername ?? null,
        forum_profile_link ?? forumProfileLink ?? null,
        role ?? 'user',
        about ?? null,
        avatar_url ?? avatarUrl ?? null
      ]
    );

    const [newUser] = await query('SELECT * FROM users WHERE id = ?', [id]);
    if (newUser && newUser.password) delete newUser.password;
    res.status(201).json({ success: true, data: newUser });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update user
router.put('/:id', async (req, res) => {
  try {
    const userId = req.params.id;

    // Fetch current user to avoid sending undefined params
    const [current] = await query('SELECT * FROM users WHERE id = ?', [userId]);
    if (!current) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const {
      username,
      email,
      discord_id,
      discordId,
      ucp_name,
      ucpName,
      forum_username,
      forumUsername,
      forum_profile_link,
      forumProfileLink,
      role,
      about,
      avatar_url,
      avatarUrl
    } = req.body;

    // Use current values when fields are undefined to prevent undefined bind params
    const nextUsername = username ?? current.username;
    const nextEmail = email ?? current.email;
    const nextDiscord = discord_id ?? discordId ?? current.discord_id ?? null;
    const nextUcp = ucp_name ?? ucpName ?? current.ucp_name ?? null;
    const nextForumUsername = forum_username ?? forumUsername ?? current.forum_username ?? null;
    const nextForumProfile = forum_profile_link ?? forumProfileLink ?? current.forum_profile_link ?? null;
    const nextRole = role ?? current.role ?? 'user';
    const nextAbout = about ?? current.about ?? null;
    const nextAvatarUrl = avatar_url ?? avatarUrl ?? current.avatar_url ?? null;

    await query(
      `UPDATE users SET username = ?, email = ?, discord_id = ?, ucp_name = ?, 
       forum_username = ?, forum_profile_link = ?, role = ?, about = ?, avatar_url = ? WHERE id = ?`,
      [
        nextUsername,
        nextEmail,
        nextDiscord,
        nextUcp,
        nextForumUsername,
        nextForumProfile,
        nextRole,
        nextAbout,
        nextAvatarUrl,
        userId
      ]
    );

    const [updatedUser] = await query('SELECT * FROM users WHERE id = ?', [userId]);
    if (updatedUser && updatedUser.password) delete updatedUser.password;
    res.json({ success: true, data: updatedUser });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete user
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM users WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    const [user] = await query('SELECT * FROM users WHERE username = ?', [username]);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Account not found. Please click "Create Account" first.'
      });
    }
    
    // If user has a stored password, require correct password
    if (user.password) {
      if (!password) {
        return res.status(401).json({
          success: false,
          error: 'Incorrect password. Please try again.'
        });
      }

      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        return res.status(401).json({
          success: false,
          error: 'Incorrect password. Please try again.'
        });
      }
    }
    
    // Set user online on login
    try {
      await query('UPDATE users SET online = 1, last_seen = NOW() WHERE id = ?', [user.id]);
      user.online = 1;
      user.last_seen = new Date();
    } catch (err) {
      console.error('Failed to set user online on login:', err);
    }

    // Remove password from response
    delete user.password;
    
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update online status (heartbeat from frontend)
router.patch('/:id/online', async (req, res) => {
  try {
    const { id } = req.params;
    const { online } = req.body;
    await query('UPDATE users SET online = ?, last_seen = NOW() WHERE id = ?', [online ? 1 : 0, id]);
    res.json({ success: true, data: { id, online: !!online } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Forgot password - send reset link
router.post('/forgot-password', async (req, res) => {
  try {
    const { username, email } = req.body;

    if (!username && !email) {
      return res.status(400).json({ success: false, error: 'Username or email is required' });
    }

    let userRows;
    if (email) {
      userRows = await query('SELECT * FROM users WHERE email = ?', [email]);
    } else {
      userRows = await query('SELECT * FROM users WHERE username = ?', [username]);
    }

    const user = userRows[0];

    // Always respond with generic message to avoid leaking which accounts exist
    const genericMessage =
      'If an account exists for this user, a password reset link has been sent to the registered email.';

    if (!user || !user.email) {
      return res.json({ success: true, message: genericMessage });
    }

    const token = uuidv4();
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await query('UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?', [
      token,
      expires,
      user.id,
    ]);

    const { frontendUrl } = getEmailConfig();
    const resetUrl = `${frontendUrl}/?resetToken=${token}`;

    try {
      await sendPasswordResetEmail(user.email, user.username, resetUrl);
    } catch (err) {
      console.error('Failed to send password reset email:', err?.response?.data || err.message || err);
      return res
        .status(500)
        .json({ success: false, error: 'Failed to send reset email. Please try again later.' });
    }

    res.json({ success: true, message: genericMessage });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Reset password with token
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({ success: false, error: 'Token and new password are required' });
    }

    const [user] = await query(
      'SELECT * FROM users WHERE reset_token = ? AND reset_token_expires IS NOT NULL AND reset_token_expires > NOW()',
      [token]
    );

    if (!user) {
      return res
        .status(400)
        .json({ success: false, error: 'Reset link is invalid or has expired. Please request a new one.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await query(
      'UPDATE users SET password = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
      [hashedPassword, user.id]
    );

    const [updatedUser] = await query('SELECT * FROM users WHERE id = ?', [user.id]);
    if (updatedUser && updatedUser.password) delete updatedUser.password;

    res.json({ success: true, data: updatedUser });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update online status
router.patch('/:id/online', async (req, res) => {
  try {
    const { id } = req.params;
    const { online } = req.body;
    
    await query(
      'UPDATE users SET online = ?, last_seen = NOW() WHERE id = ?',
      [online ? 1 : 0, id]
    );
    
    res.json({ success: true, message: 'Online status updated' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
