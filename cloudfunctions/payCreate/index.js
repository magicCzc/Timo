'use strict';
// payCreate 云函数：潮玩系列购买下单（cloudPay 统一订单）。
// 金额单位：分。seriesId → 金额的对应关系以客户端传入为准，
// 生产环境建议在这里加一张「商品表」做服务端定价，防篡改（TODO 已注明）。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

// 服务端定价表（分）：客户端只传 seriesId，金额以这里为准
const PRICES = { s_1: 149, s_2: 169, s_3: 169 };

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const seriesId = event && event.seriesId;
    const amount = PRICES[seriesId];
    if (!amount) return fail('BAD_SERIES', '未知的潮玩系列');

    const outTradeNo = 'T' + Date.now() + Math.random().toString(36).slice(2, 8).toUpperCase();
    await db.collection('orders').add({
      data: {
        openid, seriesId, amount, outTradeNo,
        status: 'pending',
        transactionId: null,
        createdAt: Date.now(),
        paidAt: null,
      },
    });

    // 云支付 unifiedOrder 必填：body / outTradeNo / totalFee / spbillCreateIp / envId。
    // spbillCreateIp 是终端 IP，服务端调用固定回退 127.0.0.1；
    // envId 是云环境 ID（与 wx.cloud.init 同一个），缺失会在下单阶段直接报错。
    const res = await cloud.cloudPay.unifiedOrder({
      body: '苔米潮玩系列',
      outTradeNo,
      totalFee: amount,
      spbillCreateIp: '127.0.0.1',
      envId: process.env.TCB_ENV || '',
    });
    if (!res || res.returnCode !== 'SUCCESS' || !res.payment) {
      return fail('PAY_CREATE_FAIL', '支付发起失败，稍后再试');
    }
    // payment 形如 { timeStamp, nonceStr, package, signType, paySign }，客户端原样传给 wx.requestPayment
    return ok({ payment: res.payment, outTradeNo });
  } catch (e) {
    return fail('INTERNAL', '支付服务开小差了，稍后再试');
  }
};
