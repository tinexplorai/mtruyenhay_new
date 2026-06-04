/**
 * MoMo Payment Gateway Service
 * Docs: https://developers.momo.vn/v3/vi/docs/payment/payment
 */

const crypto = require('crypto');
const axios = require('axios');
const SiteSetting = require('../models/SiteSetting');

// MoMo Sandbox Environment
const MOMO_API = {
  sandbox: 'https://test-payment.momo.vn/v2/gateway/api',
  production: 'https://payment.momo.vn/v2/gateway/api',
};

/**
 * Get MoMo config from DB
 */
async function getMoMoConfig() {
  const keys = [
    'momoPartnerCode',
    'momoAccessKey',
    'momoSecretKey',
    'momoEnvironment',
    'momoRedirectUrl',
    'momoIpnUrl',
  ];
  
  const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
  const config = {};
  settings.forEach(s => config[s.key] = s.value);
  
  return {
    partnerCode: config.momoPartnerCode || '',
    accessKey: config.momoAccessKey || '',
    secretKey: config.momoSecretKey || '',
    environment: config.momoEnvironment || 'sandbox',
    redirectUrl: config.momoRedirectUrl || '',
    ipnUrl: config.momoIpnUrl || '',
  };
}

/**
 * Generate signature for MoMo request
 */
function generateSignature(data, secretKey) {
  const rawString = Object.keys(data)
    .sort()
    .map(key => `${key}=${data[key]}`)
    .join('&');
  
  return crypto
    .createHmac('sha256', secretKey)
    .update(rawString)
    .digest('hex');
}

/**
 * Create MoMo payment request
 * @param {Object} options - Payment options
 * @returns {Promise<Object>} - Payment response with payUrl
 */
async function createPayment(options) {
  const config = await getMoMoConfig();
  
  if (!config.partnerCode || !config.accessKey || !config.secretKey) {
    throw new Error('MoMo credentials not configured');
  }
  
  const {
    orderId,        // Unique order ID
    orderInfo,      // Order description
    amount,         // Amount in VND
    extraData,      // Extra data (userId, storyId, etc.)
  } = options;
  
  const requestId = orderId; // Same as orderId for simplicity
  const requestType = 'captureMoMoWallet'; // Direct capture
  const returnUrl = config.redirectUrl || `${process.env.CLIENT_URL}/payment/callback`;
  const ipnUrl = config.ipnUrl || `${process.env.API_URL}/api/purchases/momo/ipn`;
  
  // Prepare raw data for signature
  const rawData = {
    partnerCode: config.partnerCode,
    requestId,
    amount,
    orderId,
    orderInfo,
    redirectUrl: returnUrl,
    ipnUrl,
    requestType,
    extraData,
  };
  
  // Generate signature
  const signature = generateSignature(rawData, config.secretKey);
  
  // Prepare request body
  const requestBody = {
    ...rawData,
    signature,
  };
  
  console.log('[MoMo] Creating payment:', {
    orderId,
    amount,
    orderInfo,
  });
  
  try {
    const apiUrl = MOMO_API[config.environment] + '/create';
    const response = await axios.post(apiUrl, requestBody, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.partnerCode}:${config.accessKey}`,
      },
      timeout: 15000,
    });
    
    console.log('[MoMo] Response:', response.data);
    
    if (response.data.resultCode === 0) {
      return {
        success: true,
        payUrl: response.data.payUrl,
        shortLink: response.data.shortLink,
        qrCodeUrl: response.data.qrCodeUrl,
        deeplink: response.data.deeplink,
        data: response.data,
      };
    }
    
    return {
      success: false,
      errorCode: response.data.resultCode,
      message: response.data.message,
      data: response.data,
    };
  } catch (error) {
    console.error('[MoMo] Create payment error:', error.response?.data || error.message);
    return {
      success: false,
      errorCode: -1,
      message: error.message,
    };
  }
}

/**
 * Query MoMo transaction status
 * @param {string} orderId - Order ID
 * @returns {Promise<Object>} - Transaction status
 */
async function queryTransaction(orderId) {
  const config = await getMoMoConfig();
  
  if (!config.partnerCode || !config.accessKey || !config.secretKey) {
    throw new Error('MoMo credentials not configured');
  }
  
  const requestId = orderId;
  
  // Prepare raw data for signature
  const rawData = {
    partnerCode: config.partnerCode,
    requestId,
    orderId,
  };
  
  // Generate signature
  const signature = generateSignature(rawData, config.secretKey);
  
  // Prepare request body
  const requestBody = {
    ...rawData,
    signature,
  };
  
  try {
    const apiUrl = MOMO_API[config.environment] + '/query';
    const response = await axios.post(apiUrl, requestBody, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.partnerCode}:${config.accessKey}`,
      },
      timeout: 15000,
    });
    
    console.log('[MoMo] Query response:', response.data);
    
    return {
      success: response.data.resultCode === 0,
      status: response.data.resultCode === 0 ? 'SUCCESS' : 'FAILED',
      message: response.data.message,
      data: response.data,
    };
  } catch (error) {
    console.error('[MoMo] Query error:', error.response?.data || error.message);
    return {
      success: false,
      status: 'ERROR',
      message: error.message,
    };
  }
}

/**
 * Verify MoMo IPN callback signature
 * @param {Object} body - Request body from MoMo
 * @returns {boolean} - Valid signature
 */
function verifyIpnSignature(body) {
  const config = getMoMoConfigSync();
  
  if (!config.secretKey) {
    return false;
  }
  
  const { signature, ...data } = body;
  const calculatedSignature = generateSignature(data, config.secretKey);
  
  return signature === calculatedSignature;
}

/**
 * Get config synchronously (for middleware)
 */
function getMoMoConfigSync() {
  // This is a simplified version - in production, use cache
  return {
    secretKey: process.env.MOMO_SECRET_KEY || '',
  };
}

/**
 * Process MoMo IPN callback
 * @param {Object} body - IPN payload
 * @returns {Promise<Object>} - Processing result
 */
async function processIpn(body) {
  const {
    orderId,
    requestId,
    amount,
    orderInfo,
    extraData,
    resultCode,
    message,
  } = body;
  
  console.log('[MoMo] IPN received:', {
    orderId,
    amount,
    resultCode,
    message,
  });
  
  // Verify signature
  const isValid = verifyIpnSignature(body);
  if (!isValid) {
    console.error('[MoMo] Invalid IPN signature');
    return {
      success: false,
      message: 'Invalid signature',
    };
  }
  
  // Check payment result
  const isSuccess = resultCode === 0;
  
  return {
    success: true,
    isValid,
    isSuccess,
    orderId,
    amount,
    extraData,
    resultCode,
    message,
  };
}

module.exports = {
  getMoMoConfig,
  createPayment,
  queryTransaction,
  verifyIpnSignature,
  processIpn,
};
