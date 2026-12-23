import 'dotenv/config';
import { v2 as cloudinary } from 'cloudinary';

const configured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME
  && process.env.CLOUDINARY_API_KEY
  && process.env.CLOUDINARY_API_SECRET
);

if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const uploadImageBuffer = (buffer, folder = 'staynest/listings') => {
  if (!configured) {
    throw new Error('Cloudinary must be configured before uploading listing images');
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error) reject(error);
        else resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
};

export const getOwnedCloudinaryPublicId = (url, expectedFolder) => {
  if (typeof url !== 'string' || typeof expectedFolder !== 'string' || !expectedFolder) return null;
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'res.cloudinary.com') return null;
    const uploadPath = parsedUrl.pathname.split('/upload/')[1];
    if (!uploadPath) return null;

    const publicIdWithVersion = uploadPath.replace(/^v\d+\//, '');
    const lastSlash = publicIdWithVersion.lastIndexOf('/');
    const lastDot = publicIdWithVersion.lastIndexOf('.');
    const publicId = lastDot > lastSlash
      ? publicIdWithVersion.slice(0, lastDot)
      : publicIdWithVersion;
    return publicId.startsWith(`${expectedFolder}/`) ? publicId : null;
  } catch {
    return null;
  }
};

export const deleteImageByUrl = async (url, expectedFolder) => {
  if (!configured) return false;
  const publicId = getOwnedCloudinaryPublicId(url, expectedFolder);
  if (!publicId) return false;
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  return true;
};

export const uploadLocalImage = async (filePath, publicId) => {
  if (!configured) {
    throw new Error('Cloudinary must be configured to migrate locally stored images');
  }
  const result = await cloudinary.uploader.upload(filePath, {
    folder: 'staynest/listings',
    public_id: publicId,
    resource_type: 'image',
    overwrite: true,
  });
  return result.secure_url;
};

export const uploadRemoteImage = async (url, publicId) => {
  if (!configured) {
    throw new Error('Cloudinary must be configured to migrate existing listing images');
  }
  const result = await cloudinary.uploader.upload(url, {
    folder: 'staynest/listings',
    public_id: publicId,
    resource_type: 'image',
    overwrite: true,
  });
  return result.secure_url;
};
