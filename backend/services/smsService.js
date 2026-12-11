export async function sendVerificationSms(phone, otp) {
  const { MSG91_AUTH_KEY, MSG91_TEMPLATE_ID } = process.env;
  if (!MSG91_AUTH_KEY || !MSG91_TEMPLATE_ID) {
    const error = new Error("SMS verification is not configured.");
    error.code = "OTP_PROVIDER_NOT_CONFIGURED";
    throw error;
  }

  let response;
  try {
    response = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: {
        authkey: MSG91_AUTH_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        template_id: MSG91_TEMPLATE_ID,
        recipients: [{ mobiles: phone.slice(1), var1: otp }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    const error = new Error("SMS verification delivery failed.");
    error.code = "OTP_PROVIDER_DELIVERY_FAILED";
    throw error;
  }

  if (!response.ok) {
    const error = new Error("SMS verification delivery failed.");
    error.code = "OTP_PROVIDER_DELIVERY_FAILED";
    throw error;
  }
  try {
    const result = await response.json();
    if (typeof result.type !== "string" || result.type.toLowerCase() !== "success") {
      throw new Error("Provider rejected SMS delivery.");
    }
  } catch {
    const error = new Error("SMS verification delivery failed.");
    error.code = "OTP_PROVIDER_DELIVERY_FAILED";
    throw error;
  }
}
