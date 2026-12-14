set -e
export CONFIG_PATH="/data/options.json"
echo "Energy Smart Bridge (patched) starting"
nginx -v
echo "Node Version: $(node -v)"
nginx -g 'daemon off;' &
cd /bridge
node --no-warnings index.js | node /node_modules/.bin/pino-pretty --colorize --translateTime SYS:standard
