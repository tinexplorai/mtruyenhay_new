/**
 * ZaloPay Payment Gateway Service
 * Docs: https://developers.zalopay.vn/docs/v2
 */

const crypto = require('crypto');
const axios = require('axios');
const SiteSetting = require('../models/SiteSetting');

// ZaloPay API Endpoints
const ZALOPAY_API = {
  sandbox: 'https://sb-openapi.zalopay.vn/v2',
  production: 'https://openapi.zalopay.vn/v2',
};

/**
 * Get ZaloPay config from DB
 */
async function getZaloPayConfig() {
  const keys = [
    'zalopayAppId',
    'zalopayKey1',
    'zalopayKey2',
    'zalopayEnvironment',
    'zalopayReturnUrl',
    'zalopayCallbackUrl',
  ];
  
  const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
  const config = {};
  settings.forEach(s => config[s.key] = s.value);
  
  return {
    appId: config.zalopayAppId || '',
    key1: config.zalopayKey1 || '',
    key2: config.zalopayKey2 || '',
    environment: config.zalopayEnvironment || 'sandbox',
    returnUrl: config.zalopayReturnUrl || '',
    callbackUrl: config.zalopayCallbackUrl || '',
  };
}

/**
 * Generate ZaloPay MAC signature
 */
function generateMac(data, key) {
  return crypto
    .createHmac('sha256', key)
    .update(data)
    .digest('hex');
}

/**
 * Create ZaloPay payment request
 * @param {Object} options - Payment options
 * @returns {Promise<Object>} - Payment response
 */
async function createPayment(options) {
  const config = await getZaloPayConfig();
  
  if (!config.appId || !config.key1 || !config.key2) {
    throw new Error('ZaloPay credentials not configured');
  }
  
  const {
    orderId,        // Unique order ID
    orderInfo,      // Order description
    amount,         // Amount in VND
    extraData,      // Extra data (userId, storyId, etc.)
  } = options;
  
  const embedData = JSON.stringify({
    redirecturl: config.returnUrl || `${process.env.CLIENT_URL}/payment/callback`,
  });
  
  // Prepare order data
  const order = {
    app_id: parseInt(config.appId),
    app_trans_id: orderId,
    app_user: extraData?.userId || 'user',
    app_time: Date.now(),
    item: JSON.stringify([]),
    embed_data: embedData,
    callback_url: config.callbackUrl || `${process.env.API_URL}/api/purchases/zalopay/callback`,
    description: orderInfo,
    amount: amount,
  };
  
  // Generate MAC
  const data = `${order.app_id}|${order.app_trans_id}|${order.app_user}|${order.amount}|${order.app_time}|${order.embed_data}|${order.item}`;
  order.mac = generateMac(data, config.key1);
  
  console.log('[ZaloPay] Creating payment:', {
    orderId,
    amount,
    orderInfo,
  });
  
  try {
    const apiUrl = ZALOPAY_API[config.environment] + '/create';
    const form = new URLSearchParams();
    
    Object.keys(order).forEach(key => {
      form.append(key, order[key]);
    });
    
    const response = await axios.post(apiUrl, form, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: 15000,
    });
    
    console.log('[ZaloPay] Response:', response.data);
    
    if (response.data.return_code === 1) {
      return {
        success: true,
        orderUrl: response.data.order_url, // URL to redirect user
        zrToken: response.data.zr_token,
        deeplink: response.data.deeplink,
        data: response.data,
      };
    }
    
    return {
      success: false,
      errorCode: response.data.return_code,
      message: response.data.return_message,
      data: response.data,
    };
  } catch (error) {
    console.error('[ZaloPay] Create payment error:', error.response?.data || error.message);
    return {
      success: false,
      errorCode: -1,
      message: error.message,
    };
  }
}

/**
 * Verify ZaloPay callback
 * @param {Object} body - Callback payload
 * @returns {Object} - Verification result
 */
function verifyCallback(body) {
  const config = getZaloPayConfigSync();
  
  if (!config.key2) {
    return {
      success: false,
      message: 'ZaloPay key2 not configured',
    };
  }
  
  const { data, mac } = body;
  
  // Verify MAC
  const calculatedMac = generateMac(data, config.key2);
  const isValid = mac === calculatedMac;
  
  if (!isValid) {
    console.error('[ZaloPay] Invalid callback MAC');
    return {
      success: false,
      isValid: false,
      message: 'Invalid MAC',
    };
  }
  
  // Parse data
  let decodedData;
  try {
    decodedData = JSON.parse(data);
  } catch (e) {
    console.error('[ZaloPay] Failed to parse callback data');
    return {
      success: false,
      isValid: true,
      message: 'Invalid data format',
    };
  }
  
  const isSuccess = decodedData.return_code === 1;
  
  console.log('[ZaloPay] Callback verification:', {
    isValid,
    isSuccess,
    orderId: decodedData.app_trans_id,
    amount: decodedData.amount,
  });
  
  return {
    success: true,
    isValid,
    isSuccess,
    orderId: decodedData.app_trans_id,
    amount: decodedData.amount,
    extraData: decodedData.embed_data,
    data: decodedData,
  };
}

/**
 * Query ZaloPay transaction status
 * @param {string} orderId - Order ID
 * @returns {Promise<Object>} - Transaction status
 */
async function queryTransaction(orderId) {
  const config = await getZaloPayConfig();
  
  if (!config.appId || !config.key1) {
    throw new Error('ZaloPay credentials not configured');
  }
  
  const appTransId = orderId;
  const timestamp = Date.now();
  
  // Prepare query data
  const data = `${config.appId}|${appTransId}|${config.key1}`;
  const mac = generateMac(data, config.key1);
  
  const params = {
    app_id: config.appId,
    app_trans_id: appTransId,
    mac,
  };
  
  try {
    const apiUrl = ZALOPAY_API[config.environment] + '/query';
    const form = new URLSearchParams(params);
    
    const response = await axios.post(apiUrl, form, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: 15000,
    });
    
    console.log('[ZaloPay] Query response:', response.data);
    
    return {
      success: response.data.return_code === 1,
      status: response.data.return_code === 1 ? 'SUCCESS' : 'FAILED',
      message: response.data.return_message,
      data: response.data,
    };
  } catch (error) {
    console.error('[ZaloPay] Query error:', error.response?.data || error.message);
    return {
      success: false,
      status: 'ERROR',
      message: error.message,
    };
  }
}

/**
 * Get config synchronously (for middleware)
 */
function getZaloPayConfigSync() {
  return {
    key2: process.env.ZALOPAY_KEY2 || '',
  };
}

module.exports = {
  getZaloPayConfig,
  createPayment,
  verifyCallback,
  queryTransaction,
};
