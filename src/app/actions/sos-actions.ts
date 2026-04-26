'use server';

import twilio from 'twilio';

export async function notifyContactsAction(
  contacts: { phone: string; name: string }[],
  userName: string,
  location: { latitude: number; longitude: number }
) {
  // ✅ Environment variables (match your setup)
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const fromNumber = process.env.TWILIO_FROM_NUMBER;

  // ✅ Safety check
  if (!accountSid || !authToken || !fromNumber) {
    console.warn('Twilio not configured');
    return { success: false, error: 'Twilio not configured' };
  }

  const client = twilio(accountSid, authToken);

  // ✅ Short Google Maps link (important for trial accounts)
  const locationUrl = `https://maps.google.com/?q=${location.latitude},${location.longitude}`;

  // ✅ SHORT message (fixes error 30044)
  let messageBody = `SOS! Location: ${locationUrl}`;

  // ✅ Conditional messages (kept SHORT)
  if (userName.includes('(Audio Alert)')) {
    messageBody = `Audio Alert! ${locationUrl}`;
  } else if (userName.includes('(Photo Alert)')) {
    messageBody = `Photo Alert! ${locationUrl}`;
  } else {
    messageBody = `SOS! ${userName} ${locationUrl}`;
  }

  try {
    let results;

    // ✅ Send to all contacts if available
    if (contacts && contacts.length > 0) {
      results = await Promise.allSettled(
        contacts.map(contact =>
          client.messages.create({
            body: messageBody,
            from: fromNumber,
            to: contact.phone, // must be +91XXXXXXXXXX
          })
        )
      );
    } else {
      // ✅ Fallback test number
      results = [
        await client.messages.create({
          body: messageBody,
          from: fromNumber,
          to: "+917208642773",
        })
      ];
    }

    // ✅ Count success
    const successCount = results.filter(
      (r: any) => r.status === 'fulfilled'
    ).length;

    // ✅ Debug log (important)
    console.log(`SMS sent: ${successCount}/${contacts?.length || 1}`);

    return {
      success: true,
      count: successCount,
      total: contacts?.length || 1,
    };

  } catch (error: any) {
    console.error('Twilio error:', error);
    return { success: false, error: error.message };
  }
}