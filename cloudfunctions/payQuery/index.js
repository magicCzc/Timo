'use strict';
// payQuery 云函数：支付结果确认（客户端 wx.requestPayment 成功后调用）。
// 纪律：不信任客户端回调，一律以主动查单为准；查到 SUCCESS 才发权益（幂等）。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const outTradeNo = event && event.outTradeNo;
    if (!outTradeNo) return fail('BAD_ORDER', '订单号缺失');

    const hit = await db.collection('orders').where({ outTradeNo, openid }).limit(1).get();
    const order = (hit.data || [])[0];
    if (!order) return fail('NOT_FOUND', '订单不存在');
    if (order.status === 'paid') return ok({ paid: true, seriesId: order.seriesId });

    const res = await cloud.cloudPay.queryOrder({ outTradeNo });
    const paid = res && res.tradeState === 'SUCCESS';
    if (!paid) return ok({ paid: false });

    // 权益落地：订单标记 paid + users.entitlements 记一份（跨设备生效的真相）
    const now = Date.now();
    await db.collection('orders').doc(order._id).update({
      data: { status: 'paid', transactionId: res.transactionId || null, paidAt: now },
    });
    await db.collection('users').doc(openid).update({
      data: { entitlements: { [order.seriesId]: { by: 'pay', at: now } } },
    }).catch(() => {});
    return ok({ paid: true, seriesId: order.seriesId });
  } catch (e) {
    return fail('INTERNAL', '支付确认开小差了，稍后回来看');
  }
};
