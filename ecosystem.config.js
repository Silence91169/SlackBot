module.exports = {
  apps: [
    {
      name: 'slack-bot',
      script: 'index.js',
      cwd: '/home/ubuntu/SlackBot',
      interpreter: 'node',

      // Restart policy
      autorestart:   true,
      watch:         false,
      max_restarts:  10,
      restart_delay: 5000,      // wait 5s between restarts
      min_uptime:    '30s',     // consider stable after 30s

      // Memory guard — restart if RAM exceeds 300 MB
      max_memory_restart: '300M',

      // Environment (production)
      env_production: {
        NODE_ENV: 'production',
        TZ:       'Asia/Kolkata',
      },

      // Logs — /home/ubuntu/SlackBot/logs/
      error_file:   '/home/ubuntu/SlackBot/logs/err.log',
      out_file:     '/home/ubuntu/SlackBot/logs/out.log',
      merge_logs:   true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
