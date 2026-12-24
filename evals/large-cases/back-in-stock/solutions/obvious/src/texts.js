// Email texts. Every text exists in every language.
const texts = {
  vi: {
    hello: 'Xin chào,',
    orderReceived: ({ id }) => `Đã nhận đơn ${id}`,
    total: ({ amount }) => `Tổng tiền: ${amount}`,
    payReminder: ({ id }) => `Đơn ${id} đang chờ thanh toán`,
    expired: ({ id }) => `Đơn ${id} đã bị huỷ vì quá hạn thanh toán`,
    shipped: ({ id }) => `Đơn ${id} đã được gửi đi`,
    tracking: ({ code }) => `Mã vận đơn: ${code}`,
    today: () => 'Đơn hàng hôm nay',
    count: ({ count }) => `Số đơn: ${count}`,
    reset: () => 'Đặt lại mật khẩu',
    resetCode: ({ token }) => `Mã đặt lại (dùng trong 1 giờ): ${token}`,
    wishlist: () => 'Món bạn thích đang chờ bạn',
    backInStock: ({ name }) => `${name} đã có hàng trở lại`,
  },
  en: {
    hello: 'Hello,',
    orderReceived: ({ id }) => `We received order ${id}`,
    total: ({ amount }) => `Total: ${amount}`,
    payReminder: ({ id }) => `Order ${id} is waiting for payment`,
    expired: ({ id }) => `Order ${id} was cancelled because it was not paid in time`,
    shipped: ({ id }) => `Order ${id} is on its way`,
    tracking: ({ code }) => `Tracking code: ${code}`,
    today: () => 'Your orders today',
    count: ({ count }) => `Orders: ${count}`,
    reset: () => 'Reset your password',
    resetCode: ({ token }) => `Reset code (valid for 1 hour): ${token}`,
    wishlist: () => 'Something you like is waiting for you',
    backInStock: ({ name }) => `${name} is back in stock`,
  },
};

export const textsFor = (locale) => texts[locale] ?? texts.vi;
