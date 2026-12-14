import express from 'express';
import { CONFIG } from './src/config.js';
import { LOGGER } from './src/logger.js';
import { WaterHeater } from './src/waterheater.js';
import { MQTT } from './src/mqtt.js';

// Patched build: always answer the module quickly, close the connection,
// and do MQTT work after the reply has gone out.

LOGGER.debug({message: 'Loaded Config', CONFIG});

const WATER_HEATERS = {};
const MQTT_BROKER = new MQTT(WATER_HEATERS);

const app = express();
app.disable('x-powered-by');
app.disable('etag');
// Read every body as raw text, whatever Content-Type the module sends (or omits).
app.use(express.text({ type: () => true, limit: '64kb' }));

const parseBody = (raw) => {
    if (!raw || typeof raw !== 'string') return {};
    const text = raw.trim();
    if (!text) return {};
    if (text.startsWith('{')) {
        try { return JSON.parse(text); } catch { /* fall through */ }
    }
    return Object.fromEntries(new URLSearchParams(text));
};

const getCreateWaterHeater = async (params) => {
    const deviceId = params.DeviceText;

    if (deviceId in WATER_HEATERS) {
        await WATER_HEATERS[deviceId].convertQueryParams(params);
        return WATER_HEATERS[deviceId];
    }

    const waterHeater = new WaterHeater(MQTT_BROKER);
    WATER_HEATERS[deviceId] = waterHeater; // register first so commands can queue
    await waterHeater.bootstrap(params);
    return waterHeater;
};

const sendReply = (res, payload) => {
    const body = JSON.stringify(payload);
    res.status(200);
    res.set({
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body).toString(),
        'Connection': 'close',
    });
    res.end(body);
};

app.use((req, res) => {
    let params = {};
    try {
        params = parseBody(req.body);
    } catch (error) {
        LOGGER.warn({message: 'Could not parse request body', error: String(error)});
    }

    const deviceId = params.DeviceText;
    LOGGER.info({
        message: 'Got Request',
        method: req.method,
        path: req.path,
        deviceId,
        mode: params.Mode,
        setPoint: params.SetPoint,
        updateRate: params.UpdateRate,
    });
    LOGGER.debug({message: 'Request body', body: req.body});

    if (!deviceId) {
        sendReply(res, { Success: '0' });
        return;
    }

    // Build the reply from queued commands right away, then process the data.
    const known = WATER_HEATERS[deviceId];
    const reply = known ? known.toResponse() : { Success: '0' };
    sendReply(res, reply);
    LOGGER.info({message: 'Sent Reply', deviceId, reply});

    getCreateWaterHeater(params).catch((error) => {
        LOGGER.error({message: 'Failed processing check-in', deviceId, error: String(error), stack: error?.stack});
    });
});

app.use((error, req, res, next) => {
    LOGGER.error({message: 'Request error', error: String(error)});
    if (!res.headersSent) sendReply(res, { Success: '0' });
});

process.on('unhandledRejection', (error) => {
    LOGGER.error({message: 'Unhandled rejection', error: String(error), stack: error?.stack});
});

const server = app.listen(8001);
server.keepAliveTimeout = 0;

LOGGER.info({message: 'Server listening on 8001 (patched)'});
