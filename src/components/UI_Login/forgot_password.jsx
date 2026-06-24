import React, { useState } from "react";
import { ArrowLeft, CheckCircle2, CircleX, Eye, EyeOff, Mail, ShieldAlert, ShieldCheck } from "lucide-react";
import Button from "../UI/button";
import Card, { CardContent, CardDescription, CardHeader, CardTitle } from "../UI/card";
import InputField from "../UI/InputField";
import { forgotPassword, resetPassword } from "../../services/api";
import {
  evaluatePasswordPolicy,
  getPasswordPolicyItems,
  PASSWORD_POLICY_DEFAULT_MAX_LENGTH,
} from "../../utils/passwordPolicy";

export default function ForgotPassword({ onBack, onResetSuccess, securitySettings = {} }) {
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState("request");
  const [showPassword, setShowPassword] = useState(false);
  const [isPasswordFieldActive, setIsPasswordFieldActive] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const maximumPasswordLength = Number(securitySettings.maximumPasswordLength) || PASSWORD_POLICY_DEFAULT_MAX_LENGTH;
  const passwordPolicyOptions = { maximumPasswordLength };
  const passwordPolicy = evaluatePasswordPolicy(password, passwordPolicyOptions);
  const passwordPolicyItems = getPasswordPolicyItems(password, passwordPolicyOptions);
  const hasPasswordInput = password.length > 0;

  const handleRequestCode = async (event) => {
    event.preventDefault();

    if (!identifier.trim()) {
      setError("Email is required.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const result = await forgotPassword({ identifier: identifier.trim() });
      setStep("reset");
      setCode("");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setIsPasswordFieldActive(false);
      setMessage(result.message || "If the account exists, a reset code has been sent.");
    } catch (requestError) {
      setError(
        requestError.code === "ECONNABORTED"
          ? "Sending the reset code took too long. Check SMTP settings and internet access, then try again."
          : requestError.response?.data?.message || "Unable to process forgot password request."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();

    if (!identifier.trim()) {
      setError("Email is required.");
      return;
    }

    if (!code.trim()) {
      setError("Reset code is required.");
      return;
    }

    if (!password) {
      setError("New password is required.");
      return;
    }

    if (!passwordPolicy.isValid) {
      setError(
        `Password is not strong enough. Use ${passwordPolicy.minimumPasswordLength} to ${maximumPasswordLength} characters and include letters, numbers, and symbols.`
      );
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const result = await resetPassword({
        identifier: identifier.trim(),
        code: code.trim(),
        password,
        confirmPassword,
      });
      const successMessage =
        result.message || "Password reset successful. You can sign in with your new password.";

      if (typeof onResetSuccess === "function") {
        onResetSuccess({
          identifier: identifier.trim(),
          message: successMessage,
        });
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setCode("");
      setShowPassword(false);
      setIsPasswordFieldActive(false);
      setStep("request");
      setMessage(successMessage);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card as="section" className="shadow-xl">
      <CardHeader>
        <CardTitle>Forgot Password</CardTitle>
        <CardDescription>
          {step === "request"
            ? "Enter your email address and we'll send you a 6-digit code to reset your password."
            : "Enter the 6-digit code sent to your email and create a new password."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-700">
            {error}
          </div>
        ) : null}
        {message ? (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-700">
            {message}
          </div>
        ) : null}

        <form
          className="grid gap-4"
          onSubmit={step === "request" ? handleRequestCode : handleResetPassword}
        >
          {step === "request" ? (
            <InputField
              label="Email"
              name="forgotIdentifier"
              autoComplete="email"
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                setError("");
                setMessage("");
              }}
              placeholder="Enter your email"
              icon={Mail}
            />
          ) : null}

          {step === "reset" ? (
            <>
              <InputField
                label="6-Digit Code"
                name="forgotResetCode"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D+/g, "").slice(0, 6));
                  setError("");
                  setMessage("");
                }}
                placeholder="000000"
              />
              <p className="-mt-2 text-sm leading-6 text-slate-500">
                Enter the 6-digit code sent to your email.
              </p>
              <div
                className="relative"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setIsPasswordFieldActive(false);
                  }
                }}
                onFocus={() => setIsPasswordFieldActive(true)}
              >
                <InputField
                  label="New Password"
                  name="forgotNewPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                    setMessage("");
                  }}
                  onFocus={() => setIsPasswordFieldActive(true)}
                  placeholder="Enter new password"
                  inputClassName="pr-12"
                  maxLength={maximumPasswordLength}
                />
                <Button
                  type="button"
                  variant="icon"
                  size="sm"
                  icon={showPassword ? EyeOff : Eye}
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-[34px]"
                />
              </div>
              {isPasswordFieldActive ? (
                <div
                  className={`rounded-2xl border p-4 shadow-sm transition ${
                    !hasPasswordInput
                      ? "border-slate-200 bg-slate-50"
                      : passwordPolicy.strength === "strong"
                        ? "border-emerald-200 bg-emerald-50"
                        : passwordPolicy.strength === "weak"
                          ? "border-rose-200 bg-rose-50"
                          : "border-amber-200 bg-amber-50"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                        !hasPasswordInput
                          ? "bg-slate-200 text-slate-600"
                          : passwordPolicy.strength === "strong"
                            ? "bg-emerald-100 text-emerald-700"
                            : passwordPolicy.strength === "weak"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {!hasPasswordInput ? (
                        <ShieldCheck aria-hidden="true" size={18} />
                      ) : passwordPolicy.strength === "strong" ? (
                        <ShieldCheck aria-hidden="true" size={18} />
                      ) : (
                        <ShieldAlert aria-hidden="true" size={18} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">Password requirements</p>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] ${
                            !hasPasswordInput
                              ? "bg-slate-200 text-slate-600"
                              : passwordPolicy.strength === "strong"
                                ? "bg-emerald-100 text-emerald-700"
                                : passwordPolicy.strength === "weak"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {passwordPolicy.strengthLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {passwordPolicy.strengthMessage}
                      </p>
                      <div
                        className="mt-3 grid gap-2"
                        style={{ gridTemplateColumns: `repeat(${passwordPolicyItems.length}, minmax(0, 1fr))` }}
                        aria-hidden="true"
                      >
                        {passwordPolicyItems.map((item, index) => (
                          <span
                            className={`h-2 rounded-full transition ${
                              index < passwordPolicy.satisfiedCount
                                ? passwordPolicy.strength === "strong"
                                  ? "bg-emerald-500"
                                  : passwordPolicy.strength === "weak"
                                    ? "bg-rose-500"
                                    : "bg-amber-500"
                                : "bg-slate-200"
                            }`}
                            key={item.key}
                          />
                        ))}
                      </div>
                      <div className="mt-3 grid gap-2">
                        {passwordPolicyItems.map((item) => (
                          <div className="flex items-center gap-2.5 text-sm" key={item.key}>
                            {item.satisfied ? (
                              <CheckCircle2 aria-hidden="true" className="shrink-0 text-emerald-600" size={16} />
                            ) : hasPasswordInput ? (
                              <CircleX
                                aria-hidden="true"
                                className={`shrink-0 ${
                                  passwordPolicy.strength === "weak" ? "text-rose-600" : "text-amber-600"
                                }`}
                                size={16}
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300"
                              />
                            )}
                            <span
                              className={
                                item.satisfied
                                  ? "font-medium text-emerald-700"
                                  : hasPasswordInput
                                    ? passwordPolicy.strength === "weak"
                                      ? "text-rose-800"
                                      : "text-amber-800"
                                    : "text-slate-600"
                              }
                            >
                              {item.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              <InputField
                label="Confirm New Password"
                name="forgotConfirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError("");
                  setMessage("");
                }}
                placeholder="Confirm new password"
                maxLength={maximumPasswordLength}
              />
            </>
          ) : null}

          <Button type="submit" fullWidth loading={loading}>
            {step === "request" ? "Send Reset Code" : "Reset Password"}
          </Button>
          {step === "reset" ? (
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => {
                setStep("request");
                setCode("");
                setPassword("");
                setConfirmPassword("");
                setShowPassword(false);
                setIsPasswordFieldActive(false);
                setError("");
                setMessage("");
              }}
            >
              Request New Code
            </Button>
          ) : null}
          <Button type="button" variant="ghost" icon={ArrowLeft} onClick={onBack}>
            Back to Login
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
