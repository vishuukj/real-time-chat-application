const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { ApiError } = require('../middleware/errorHandler');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

// Detect real image type from magic bytes (never trust client mimetype / extension).
function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  const head = buf.slice(0, 6).toString('ascii');
  if (head === 'GIF87a' || head === 'GIF89a') return { mime: 'image/gif', ext: 'gif' };
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

const localAdapter = {
  name: 'local',
  async save(buf, ext) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const file = `${crypto.randomUUID()}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOAD_DIR, file), buf);
    return `${env.PUBLIC_URL}/uploads/${file}`;
  },
  isTrustedUrl: (url) => url.startsWith(`${env.PUBLIC_URL}/uploads/`),
};

function cloudinaryAdapter() {
  const cloudinary = require('cloudinary').v2;
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return {
    name: 'cloudinary',
    save(buf) {
      return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({ folder: 'real-time-chat', resource_type: 'image' }, (err, r) =>
          err ? reject(err) : resolve(r.secure_url)
        );
        stream.end(buf);
      });
    },
    isTrustedUrl: (url) => url.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`),
  };
}

const adapter = env.STORAGE_PROVIDER === 'cloudinary' ? cloudinaryAdapter() : localAdapter;

async function storeImage(file) {
  if (!file) throw new ApiError(400, 'No file uploaded');
  const type = sniffImage(file.buffer);
  if (!type) throw new ApiError(415, 'Unsupported file type. Allowed: JPEG, PNG, GIF, WebP');
  const url = await adapter.save(file.buffer, type.ext);
  return { url, mimeType: type.mime, size: file.size, originalName: (file.originalname || '').slice(0, 200) };
}

module.exports = { storeImage, isTrustedUrl: (u) => adapter.isTrustedUrl(u), sniffImage, UPLOAD_DIR, adapterName: adapter.name };
