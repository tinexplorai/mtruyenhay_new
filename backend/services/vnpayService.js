/**
 * VNPay Payment Gateway Service
 * Docs: https://sandbox.vnpayment.vn/apis/
 */

const crypto = require('crypto');
const querystring = require('querystring');
const SiteSetting = require('../models/SiteSetting');

// VNPay Endpoints
const VNPAY_API = {
  sandbox: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
  production: 'https://vnpay.vn/paymentv2/vpcpay.html',
};

/**
 * Get VNPay config from DB
 */
async function getVNPayConfig() {
  const keys = [
    'vnpayTmnCode',
    'vnpayHashSecret',
    'vnpayEnvironment',
    'vnpayReturnUrl',
    'vnpayIpnUrl',
  ];
  
  const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
  const config = {};
  settings.forEach(s => config[s.key] = s.value);
  
  return {
    tmnCode: config.vnpayTmnCode || '',
    hashSecret: config.vnpayHashSecret || '',
    environment: config.vnpayEnvironment || 'sandbox',
    returnUrl: config.vnpayReturnUrl || '',
    ipnUrl: config.vnpayIpnUrl || '',
  };
}

/**
 * Create VNPay payment URL
 * @param {Object} options - Payment options
 * @returns {Promise<Object>} - Payment URL and data
 */
async function createPayment(options) {
  const config = await getVNPayConfig();
  
  if (!config.tmnCode || !config.hashSecret) {
    throw new Error('VNPay credentials not configured');
  }
  
  const {
    orderId,        // Unique order ID
    orderInfo,      // Order description
    amount,         // Amount in VND
    extraData,      // Extra data (userId, storyId, etc.)
  } = options;
  
  // VNPay requires amount * 100
  const amountVND = amount * 100;
  
  const date = new Date();
  const createDate = date.toISOString().replace(/[-:T.]/g, '').slice(0, 14);
  const txnRef = orderId;
  
  // Prepare VNPay parameters
  const vnp_Params = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: config.tmnCode,
    vnp_Amount: amountVND,
    vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: orderInfo,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: config.returnUrl || `${process.env.CLIENT_URL}/payment/callback`,
    vnp_IpAddr: '127.0.0.1', // Will be replaced with real IP in production
    vnp_CreateDate: createDate,
  };
  
  // Add extra data if provided
  if (extraData) {
    vnp_Params.vnp_AdditionalData = extraData;
  }
  
  // Sort parameters
  const sortedParams = Object.keys(vnp_Params)
    .sort()
    .reduce((acc, key) => {
      acc[key] = vnp_Params[key];
      return acc;
    }, {});
  
  // Generate signature
  const signData = querystring.stringify(sortedParams);
  const signature = crypto
    .createHmac('sha512', config.hashSecret)
    .update(signData)
    .digest('hex');
  
  // Build payment URL
  const paymentUrl = `${VNPAY_API[config.environment]}?${signData}&vnp_SecureHash=${signature}`;
  
  console.log('[VNPay] Creating payment:', {
    orderId,
    amount,
    orderInfo,
  });
  
  return {
    success: true,
    paymentUrl,
    orderId,
    amount: amountVND,
    data: vnp_Params,
  };
}

/**
 * Verify VNPay IPN callback
 * @param {Object} query - Query parameters from VNPay
 * @returns {Object} - Verification result
 */
function verifyIpn(query) {
  const config = getVNPayConfigSync();
  
  if (!config.hashSecret) {
    return {
      success: false,
      message: 'VNPay secret not configured',
    };
  }
  
  const { vnp_SecureHash, ...responseData } = query;
  
  // Sort parameters
  const sortedParams = Object.keys(responseData)
    .sort()
    .reduce((acc, key) => {
      acc[key] = responseData[key];
      return acc;
    }, {});
  
  // Generate signature
  const signData = querystring.stringify(sortedParams);
  const calculatedSignature = crypto
    .createHmac('sha512', config.hashSecret)
    .update(signData)
    .digest('hex');
  
  // Verify signature
  const isValid = calculatedSignature === vnp_SecureHash;
  
  // Check response code
  const resultCode = query.vnp_ResponseCode;
  const isSuccess = resultCode === '00';
  
  console.log('[VNPay] IPN verification:', {
    isValid,
    isSuccess,
    resultCode,
    message: query.vnp_Message,
  });
  
  return {
    success: true,
    isValid,
    isSuccess,
    orderId: query.vnp_TxnRef,
    amount: query.vnp_Amount ? parseInt(query.vnp_Amount) / 100 : 0,
    extraData: query.vnp_AdditionalData,
    resultCode,
    message: query.vnp_Message,
  };
}

/**
 * Get config synchronously (for middleware)
 */
function getVNPayConfigSync() {
  return {
    hashSecret: process.env.VNPAY_HASH_SECRET || '',
  };
}

/**
 * Query VNPay transaction status (requires additional API)
 * @param {string} orderId - Order ID
 * @returns {Promise<Object>} - Transaction status
 */
async function queryTransaction(orderId) {
  const config = await getVNPayConfig();
  
  if (!config.tmnCode || !config.hashSecret) {
    throw new Error('VNPay credentials not configured');
  }
  
  const date = new Date();
  const queryTime = date.toISOString().replace(/[-:T.]/g, '').slice(0, 14);
  
  // Prepare query parameters
  const queryParams = {
    vnp_RequestId: orderId,
    vnp_Version: '2.1.0',
    vnp_Command: 'querydr',
    vnp_TmnCode: config.tmnCode,
    vnp_TxnRef: orderId,
    vnp_OrderInfo: 'Query transaction status',
    vnp_TransactionDate: date.toISOString().slice(0, 10).replace(/-/g, ''),
    vnp_CreateDate: queryTime,
  };
  
  // Sort and generate signature
  const sortedParams = Object.keys(queryParams).sort().reduce((acc, key) => {
    acc[key] = queryParams[key];
    return acc;
  }, {});
  
  const signData = querystring.stringify(sortedParams);
  const signature = crypto
    .createHmac('sha512', config.hashSecret)
    .update(signData)
    .digest('hex');
  
  // VNPay query API (not available in sandbox)
  const queryUrl = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  
  console.log('[VNPay] Query transaction:', orderId);
  
  // Note: VNPay query API requires separate endpoint
  // This is a placeholder - implement based on actual VNPay API
  return {
    success: false,
    message: 'Query API not implemented yet',
  };
}

module.exports = {
  getVNPayConfig,
  createPayment,
  verifyIpn,
  queryTransaction,
};
