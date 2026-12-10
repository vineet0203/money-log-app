import { Linking } from 'react-native';

/**
 * Opens the WhatsApp app directly with the given phone number and pre-filled message,
 * falling back to https://wa.me if the custom URL scheme is unavailable.
 */
export async function openWhatsAppWithMessage(
  phone: string,
  message: string
): Promise<boolean> {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return false;

  const encoded = encodeURIComponent(message);
  const appUrl = `whatsapp://send?phone=${digits}&text=${encoded}`;
  const webUrl = `https://wa.me/${digits}?text=${encoded}`;

  try {
    const canOpenApp = await Linking.canOpenURL(appUrl);
    await Linking.openURL(canOpenApp ? appUrl : webUrl);
    return true;
  } catch {
    try {
      await Linking.openURL(webUrl);
      return true;
    } catch {
      return false;
    }
  }
}
