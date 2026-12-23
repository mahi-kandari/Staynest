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

export const deleteImageByUrl = async (url) => {
  if (!configured || !url?.includes('res.cloudinary.com')) return;
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
  if (match) await cloudinary.uploader.destroy(match[1], { resource_type: 'image' });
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
