/**
 * MinIO Configuration
 * S3-compatible object storage for files
 */

const Minio = require('minio');
const { MINIO_BUCKETS } = require('./constants');

let minioClient = null;

/**
 * Create MinIO client instance
 */
const createMinioClient = () => {
  if (minioClient) {
    return minioClient;
  }

  const endpoint = process.env.MINIO_ENDPOINT || 'localhost';
  const port = parseInt(process.env.MINIO_PORT || '9000', 10);
  const useSSL = process.env.MINIO_USE_SSL === 'true';
  const accessKey = process.env.MINIO_ACCESS_KEY;
  const secretKey = process.env.MINIO_SECRET_KEY;

  if (!accessKey || !secretKey) {
    throw new Error('MinIO access key and secret key are required');
  }

  minioClient = new Minio.Client({
    endPoint: endpoint,
    port: port,
    useSSL: useSSL,
    accessKey: accessKey,
    secretKey: secretKey,
  });

  return minioClient;
};

/**
 * Get MinIO client instance
 */
const getMinioClient = () => {
  if (!minioClient) {
    return createMinioClient();
  }
  return minioClient;
};

/**
 * Initialize required buckets
 * Creates buckets if they don't exist
 */
const initializeBuckets = async () => {
  const client = getMinioClient();
  const buckets = Object.values(MINIO_BUCKETS);

  console.log('🪣 Initializing MinIO buckets...');

  for (const bucketName of buckets) {
    try {
      const exists = await client.bucketExists(bucketName);

      if (!exists) {
        await client.makeBucket(bucketName);
        console.log(`   ✅ Created bucket: ${bucketName}`);

        // Note: Buckets are private by default
        // Access is controlled via presigned URLs
      } else {
        console.log(`   ℹ️  Bucket exists: ${bucketName}`);
      }
    } catch (error) {
      console.error(`   ❌ Error with bucket ${bucketName}:`, error.message);
      throw error;
    }
  }

  console.log('✅ MinIO buckets initialized');
};

/**
 * Connect to MinIO and initialize buckets
 */
const connectMinio = async () => {
  try {
    console.log('🪣 Connecting to MinIO...');

    const client = createMinioClient();

    // Test connection by listing buckets
    await client.listBuckets();

    console.log('✅ MinIO Connected Successfully');

    // Initialize required buckets
    await initializeBuckets();

    return client;
  } catch (error) {
    console.error('❌ MinIO connection failed:', error.message);
    throw error;
  }
};

/**
 * Upload file to MinIO
 * @param {string} bucketName - Target bucket
 * @param {string} objectName - Object name (file path in bucket)
 * @param {Buffer|Stream} data - File data
 * @param {number} size - File size in bytes
 * @param {object} metadata - Optional metadata
 */
const uploadFile = async (bucketName, objectName, data, size, metadata = {}) => {
  const client = getMinioClient();

  try {
    await client.putObject(bucketName, objectName, data, size, metadata);

    return {
      bucket: bucketName,
      objectName: objectName,
      size: size,
    };
  } catch (error) {
    console.error('❌ MinIO upload error:', error.message);
    throw error;
  }
};

/**
 * Upload file from file path
 * @param {string} bucketName - Target bucket
 * @param {string} objectName - Object name
 * @param {string} filePath - Local file path
 * @param {object} metadata - Optional metadata
 */
const uploadFileFromPath = async (bucketName, objectName, filePath, metadata = {}) => {
  const client = getMinioClient();

  try {
    await client.fPutObject(bucketName, objectName, filePath, metadata);

    const stat = await client.statObject(bucketName, objectName);

    return {
      bucket: bucketName,
      objectName: objectName,
      size: stat.size,
      etag: stat.etag,
    };
  } catch (error) {
    console.error('❌ MinIO upload error:', error.message);
    throw error;
  }
};

/**
 * Get presigned URL for download
 * @param {string} bucketName - Bucket name
 * @param {string} objectName - Object name
 * @param {number} expirySeconds - URL expiry time (default: 1 hour)
 */
const getPresignedDownloadUrl = async (bucketName, objectName, expirySeconds = 3600) => {
  const client = getMinioClient();

  try {
    const url = await client.presignedGetObject(bucketName, objectName, expirySeconds);
    return url;
  } catch (error) {
    console.error('❌ MinIO presigned URL error:', error.message);
    throw error;
  }
};

/**
 * Get presigned URL for upload
 * @param {string} bucketName - Bucket name
 * @param {string} objectName - Object name
 * @param {number} expirySeconds - URL expiry time (default: 1 hour)
 */
const getPresignedUploadUrl = async (bucketName, objectName, expirySeconds = 3600) => {
  const client = getMinioClient();

  try {
    const url = await client.presignedPutObject(bucketName, objectName, expirySeconds);
    return url;
  } catch (error) {
    console.error('❌ MinIO presigned URL error:', error.message);
    throw error;
  }
};

/**
 * Delete file from MinIO
 * @param {string} bucketName - Bucket name
 * @param {string} objectName - Object name
 */
const deleteFile = async (bucketName, objectName) => {
  const client = getMinioClient();

  try {
    await client.removeObject(bucketName, objectName);
    return true;
  } catch (error) {
    console.error('❌ MinIO delete error:', error.message);
    throw error;
  }
};

/**
 * Delete multiple files
 * @param {string} bucketName - Bucket name
 * @param {string[]} objectNames - Array of object names
 */
const deleteFiles = async (bucketName, objectNames) => {
  const client = getMinioClient();

  try {
    await client.removeObjects(bucketName, objectNames);
    return true;
  } catch (error) {
    console.error('❌ MinIO batch delete error:', error.message);
    throw error;
  }
};

/**
 * Get file info/metadata
 * @param {string} bucketName - Bucket name
 * @param {string} objectName - Object name
 */
const getFileInfo = async (bucketName, objectName) => {
  const client = getMinioClient();

  try {
    const stat = await client.statObject(bucketName, objectName);
    return {
      size: stat.size,
      etag: stat.etag,
      lastModified: stat.lastModified,
      contentType: stat.metaData ? stat.metaData['content-type'] : null,
      metadata: stat.metaData,
    };
  } catch (error) {
    if (error.code === 'NotFound') {
      return null;
    }
    console.error('❌ MinIO stat error:', error.message);
    throw error;
  }
};

/**
 * Check if file exists
 * @param {string} bucketName - Bucket name
 * @param {string} objectName - Object name
 */
const fileExists = async (bucketName, objectName) => {
  const info = await getFileInfo(bucketName, objectName);
  return info !== null;
};

/**
 * Download file as stream
 * @param {string} bucketName - Bucket name
 * @param {string} objectName - Object name
 */
const downloadFileStream = async (bucketName, objectName) => {
  const client = getMinioClient();

  try {
    const stream = await client.getObject(bucketName, objectName);
    return stream;
  } catch (error) {
    console.error('❌ MinIO download error:', error.message);
    throw error;
  }
};

/**
 * List files in a bucket with optional prefix
 * @param {string} bucketName - Bucket name
 * @param {string} prefix - Optional prefix filter
 * @param {boolean} recursive - List recursively
 */
const listFiles = async (bucketName, prefix = '', recursive = true) => {
  const client = getMinioClient();

  return new Promise((resolve, reject) => {
    const files = [];
    const stream = client.listObjects(bucketName, prefix, recursive);

    stream.on('data', (obj) => {
      files.push({
        name: obj.name,
        size: obj.size,
        lastModified: obj.lastModified,
        etag: obj.etag,
      });
    });

    stream.on('error', (err) => {
      reject(err);
    });

    stream.on('end', () => {
      resolve(files);
    });
  });
};

/**
 * Copy file within MinIO
 * @param {string} sourceBucket - Source bucket
 * @param {string} sourceObject - Source object name
 * @param {string} destBucket - Destination bucket
 * @param {string} destObject - Destination object name
 */
const copyFile = async (sourceBucket, sourceObject, destBucket, destObject) => {
  const client = getMinioClient();

  try {
    await client.copyObject(
      destBucket,
      destObject,
      `/${sourceBucket}/${sourceObject}`,
    );
    return true;
  } catch (error) {
    console.error('❌ MinIO copy error:', error.message);
    throw error;
  }
};

module.exports = {
  createMinioClient,
  getMinioClient,
  connectMinio,
  initializeBuckets,
  uploadFile,
  uploadFileFromPath,
  getPresignedDownloadUrl,
  getPresignedUploadUrl,
  deleteFile,
  deleteFiles,
  getFileInfo,
  fileExists,
  downloadFileStream,
  listFiles,
  copyFile,
};
