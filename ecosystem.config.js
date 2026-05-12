module.exports = {
  apps: [
    {
      name: 'painel-salao',
      script: 'app.js',
      cwd: '/var/www/painel-salao-inteligente',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3011
      },
      error_file: '/var/www/painel-salao-inteligente/logs/err.log',
      out_file: '/var/www/painel-salao-inteligente/logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    }
  ]
};
