import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { Toaster, toast } from "react-hot-toast";
import { getPublicSettings, login } from "../../services/api";
import { getRoleLabel } from "../../utils/roleRoutes";
import ForgotPassword from "./forgot_password";

const REMEMBERED_EMAIL_KEY = "mgb_hris_remembered_email";
const LEGACY_REMEMBERED_USERNAME_KEY = "mgb_hris_remembered_username";
const LOGIN_SUCCESS_ALERT_DURATION_MS = 3000;
const LOGIN_ERROR_ALERT_DURATION_MS = 3500;
const CAPTCHA_RESET_SECONDS = 120;

const publicUrl = process.env.PUBLIC_URL || "";
const mgbLogo = `${publicUrl}/mgb.png`;
const backgroundImage = `${publicUrl}/background.png`;

const fadeIn = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

function readRememberedEmail() {
  try {
    return (
      window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ||
      window.localStorage.getItem(LEGACY_REMEMBERED_USERNAME_KEY) ||
      ""
    );
  } catch {
    return "";
  }
}

function createMathCaptchaChallenge() {
  const useSubtraction = Math.random() >= 0.5;

  if (useSubtraction) {
    const first = Math.floor(Math.random() * 9) + 6;
    const second = Math.floor(Math.random() * (first - 1)) + 1;

    return {
      prompt: `${first} - ${second}`,
      answer: String(first - second),
    };
  }

  const first = Math.floor(Math.random() * 9) + 1;
  const second = Math.floor(Math.random() * 9) + 1;

  return {
    prompt: `${first} + ${second}`,
    answer: String(first + second),
  };
}

function parseMathCaptchaPrompt(prompt) {
  const [leftOperand = "", operator = "+", rightOperand = ""] = String(prompt || "").split(" ");
  return { leftOperand, operator, rightOperand };
}

function formatCaptchaCountdown(seconds) {
  const safeSeconds = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function LoginField({
  error,
  id,
  label,
  rightElement,
  ...props
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-2 block text-xs font-bold text-slate-700">{label}</span>
      <div className="relative">
        <input
          id={id}
          className={`min-h-[44px] w-full rounded-md border bg-white px-4 text-sm font-semibold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 ${
            rightElement ? "pr-12" : ""
          } ${error ? "border-rose-300 ring-2 ring-rose-100" : "border-slate-300"}`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        />
        {rightElement}
      </div>
      {error ? (
        <p id={`${id}-error`} className="m-0 mt-1 flex items-center gap-1 text-xs font-semibold text-rose-700">
          <AlertCircle aria-hidden="true" size={13} />
          {error}
        </p>
      ) : null}
    </label>
  );
}

function CaptchaField({
  answer,
  answerTone,
  error,
  onChange,
  prompt,
  resetSecondsRemaining,
}) {
  const { leftOperand, operator, rightOperand } = parseMathCaptchaPrompt(prompt);
  const answerClass =
    answerTone === "correct"
      ? "border-emerald-400 bg-emerald-50 focus:border-emerald-500 focus:ring-emerald-100"
      : answerTone === "wrong"
        ? "border-rose-400 bg-rose-50 focus:border-rose-500 focus:ring-rose-100"
        : "border-slate-300 bg-white focus:border-teal-500 focus:ring-teal-100";

  return (
    <div className="rounded-md border border-slate-300 bg-slate-50 px-3 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-xs font-bold text-slate-700">Verification check</p>
        <span className="text-[11px] font-bold text-slate-500" aria-live="polite">
          Resets in {formatCaptchaCountdown(resetSecondsRemaining)}
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(108px,132px)] items-center gap-3">
        <div className="grid h-12 grid-cols-[1fr_auto_1fr_auto] items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-sm shadow-sm shadow-slate-200/70">
          <span className="text-center font-bold text-slate-800">{leftOperand}</span>
          <span className="text-center font-bold text-slate-400">{operator}</span>
          <span className="text-center font-bold text-slate-800">{rightOperand}</span>
          <span className="font-bold text-slate-400">=</span>
        </div>
        <input
          id="captcha"
          name="captcha"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={answer}
          onChange={onChange}
          placeholder="Answer"
          aria-invalid={Boolean(error)}
          className={`h-12 min-w-0 rounded-xl border px-4 text-center text-sm font-bold text-slate-900 shadow-sm shadow-slate-200/70 outline-none transition placeholder:text-slate-400 focus:ring-2 ${answerClass}`}
        />
      </div>
    </div>
  );
}

function LoginCard({
  captchaAnswer,
  captchaAnswerTone,
  captchaEnabled,
  captchaPrompt,
  errors,
  form,
  loading,
  rememberMe,
  onCaptchaChange,
  onFieldChange,
  onForgotPassword,
  onRememberMeChange,
  onSubmit,
  captchaResetSeconds,
  serverError,
  successMessage,
  setShowPassword,
  showPassword,
}) {
  return (
    <motion.section
      aria-labelledby="signin-heading"
      className="relative w-full max-w-[400px] overflow-hidden rounded-md border border-white/70 bg-white/95 shadow-[0_26px_70px_rgba(2,6,23,0.42)] backdrop-blur-sm"
      initial="hidden"
      animate="visible"
      variants={fadeIn}
      transition={{ duration: 0.45, ease: "easeOut" }}
      style={{
        clipPath: "inset(0 round 0.375rem)",
        transformStyle: "flat",
      }}
    >
      <div className="h-1 bg-[#B21F1F]" />
      <div className="px-7 pb-5 pt-7">
        <div className="text-center">
          <img
            src={mgbLogo}
            alt="MGB logo"
            className="mx-auto h-[70px] w-[70px] object-contain"
          />
          <p className="m-0 mt-5 text-[11px] font-bold uppercase tracking-[0.24em] text-slate-500">
            Mines and Geosciences Bureau
          </p>
          <h1 id="signin-heading" className="m-0 mt-2 text-[28px] font-extrabold leading-[0.96] text-slate-900">
            Human Resources<br />Information System
          </h1>
          <p className="m-0 mt-3 text-xs font-semibold text-slate-500">
            DENR Region X, Macabalan, Cagayan de Oro City
          </p>
        </div>
      </div>

      <div className="border-t border-slate-200 px-7 pb-6 pt-5">

        {serverError ? (
          <div className="mb-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold leading-5 text-rose-700" role="alert">
            <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
            <span>{serverError}</span>
          </div>
        ) : null}

        {successMessage ? (
          <div className="mb-4 flex gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold leading-5 text-emerald-700" role="status">
            <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
            <span>{successMessage}</span>
          </div>
        ) : null}

        <form className="grid gap-3.5" onSubmit={onSubmit} noValidate>
          <LoginField
            autoComplete="email"
            error={errors.email}
            id="email"
            label="Email"
            name="email"
            onChange={onFieldChange("email")}
            placeholder="Enter your email"
            type="email"
            value={form.email}
          />

          <LoginField
            autoComplete="current-password"
            error={errors.password}
            id="password"
            label="Password"
            name="password"
            onChange={onFieldChange("password")}
            placeholder="Enter your password"
            rightElement={
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-[#B21F1F] focus:outline-none focus:ring-2 focus:ring-[#B21F1F]/20"
                onClick={() => setShowPassword((visible) => !visible)}
                type="button"
              >
                {showPassword ? <EyeOff aria-hidden="true" size={16} /> : <Eye aria-hidden="true" size={16} />}
              </button>
            }
            type={showPassword ? "text" : "password"}
            value={form.password}
          />

          {captchaEnabled ? (
            <CaptchaField
              answer={captchaAnswer}
              answerTone={captchaAnswerTone}
              error={errors.captcha}
              onChange={onCaptchaChange}
              prompt={captchaPrompt}
              resetSecondsRemaining={captchaResetSeconds}
            />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="rememberMe" className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-600">
              <input
                checked={rememberMe}
                className="h-4 w-4 rounded border-slate-300 accent-[#B21F1F] focus:ring-2 focus:ring-[#B21F1F]/20"
                id="rememberMe"
                name="rememberMe"
                onChange={onRememberMeChange}
                type="checkbox"
              />
              <span>Remember me</span>
            </label>

            <button
            className="text-xs font-bold text-[#B21F1F] transition hover:text-[#971919] focus:outline-none focus:ring-2 focus:ring-[#B21F1F]/20"
            onClick={onForgotPassword}
            type="button"
          >
              Forgot Password?
            </button>
          </div>

          <button
            className="mt-1 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#B21F1F] px-5 text-sm font-bold text-white shadow-[0_16px_34px_rgba(178,31,31,0.24)] transition hover:bg-[#971919] focus:outline-none focus:ring-4 focus:ring-[#B21F1F]/20 disabled:cursor-not-allowed disabled:opacity-75"
            disabled={loading}
            type="submit"
          >
            {loading ? <Loader2 aria-hidden="true" className="animate-spin" size={17} /> : null}
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>
      </div>
    </motion.section>
  );
}

export default function Login({ onLogin }) {
  const rememberedEmail = readRememberedEmail();
  const [form, setForm] = useState({ email: rememberedEmail, password: "" });
  const [captchaChallenge, setCaptchaChallenge] = useState(() => createMathCaptchaChallenge());
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaEnabled, setCaptchaEnabled] = useState(true);
  const [captchaResetSeconds, setCaptchaResetSeconds] = useState(CAPTCHA_RESET_SECONDS);
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [securitySettings, setSecuritySettings] = useState({});
  const trimmedCaptchaAnswer = captchaAnswer.trim();
  const captchaAnswerTone =
    captchaEnabled && trimmedCaptchaAnswer
      ? trimmedCaptchaAnswer === captchaChallenge.answer
        ? "correct"
        : "wrong"
      : "idle";

  useEffect(() => {
    let active = true;

    const loadPublicSettings = async () => {
      try {
        const result = await getPublicSettings();

        if (!active) {
          return;
        }

        const enabled = result.loginCaptchaEnabled !== false;
        setCaptchaEnabled(enabled);
        setSecuritySettings(result.security || {});

        if (!enabled) {
          setCaptchaAnswer("");
          setErrors((current) => ({ ...current, captcha: "" }));
        }
      } catch {
        if (active) {
          setCaptchaEnabled(true);
        }
      }
    };

    loadPublicSettings();

    return () => {
      active = false;
    };
  }, []);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: "" }));
    setServerError("");
    setSuccessMessage("");
  };

  const refreshCaptcha = () => {
    setCaptchaChallenge(createMathCaptchaChallenge());
    setCaptchaAnswer("");
    setCaptchaResetSeconds(CAPTCHA_RESET_SECONDS);
    setErrors((current) => ({ ...current, captcha: "" }));
    setServerError("");
    setSuccessMessage("");
  };

  useEffect(() => {
    if (!captchaEnabled || forgotMode) {
      return undefined;
    }

    if (captchaResetSeconds <= 0) {
      setCaptchaChallenge(createMathCaptchaChallenge());
      setCaptchaAnswer("");
      setCaptchaResetSeconds(CAPTCHA_RESET_SECONDS);
      setErrors((current) => ({ ...current, captcha: "" }));
      setServerError("");
      setSuccessMessage("");
      return undefined;
    }

    const countdown = window.setTimeout(() => {
      setCaptchaResetSeconds((current) => Math.max(current - 1, 0));
    }, 1000);

    return () => {
      window.clearTimeout(countdown);
    };
  }, [captchaEnabled, captchaResetSeconds, forgotMode]);

  const handleCaptchaChange = (event) => {
    setCaptchaAnswer(event.target.value.replace(/\D/g, ""));
    setErrors((current) => ({ ...current, captcha: "" }));
    setServerError("");
    setSuccessMessage("");
  };

  const validate = () => {
    const nextErrors = {};
    const captchaIncorrectMessage = "Incorrect answer. Please try again.";

    if (!form.email.trim()) {
      nextErrors.email = "Email is required.";
    }

    if (!form.password) {
      nextErrors.password = "Password is required.";
    }

    const wrongCaptchaAnswer =
      captchaEnabled
      && trimmedCaptchaAnswer
      && trimmedCaptchaAnswer !== captchaChallenge.answer;

    if (captchaEnabled) {
      if (!trimmedCaptchaAnswer) {
        nextErrors.captcha = "Answer the verification check.";
      } else if (wrongCaptchaAnswer) {
        nextErrors.captcha = captchaIncorrectMessage;
      }
    }

    setErrors(nextErrors);

    if (captchaEnabled && trimmedCaptchaAnswer && nextErrors.captcha) {
      if (wrongCaptchaAnswer) {
        Swal.fire({
          title: captchaIncorrectMessage,
          icon: "error",
          toast: true,
          position: "top-end",
          width: "20rem",
          timer: LOGIN_ERROR_ALERT_DURATION_MS,
          timerProgressBar: true,
          showConfirmButton: false,
          allowOutsideClick: false,
          allowEscapeKey: true,
          backdrop: false,
          customClass: {
            popup: "rounded-md px-4 py-3 shadow-lg",
            title: "text-sm font-semibold leading-6 text-slate-700",
          },
        });
      }

      setCaptchaChallenge(createMathCaptchaChallenge());
      setCaptchaAnswer("");
      setCaptchaResetSeconds(CAPTCHA_RESET_SECONDS);

      if (wrongCaptchaAnswer) {
        setForm((current) => ({
          ...current,
          password: "",
        }));
        setShowPassword(false);
      }
    }

    return Object.keys(nextErrors).length === 0;
  };

  const persistRememberedEmail = (email) => {
    try {
      if (rememberMe) {
        window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
        window.localStorage.removeItem(LEGACY_REMEMBERED_USERNAME_KEY);
        return;
      }

      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      window.localStorage.removeItem(LEGACY_REMEMBERED_USERNAME_KEY);
    } catch {
      // Remembered login is optional and should not block sign-in.
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validate()) {
      return;
    }

    const username = form.email.trim();
    setLoading(true);
    setServerError("");
    setSuccessMessage("");

    try {
      const result = await login({
        username,
        password: form.password,
      });
      persistRememberedEmail(username);
      refreshCaptcha();
      const roleLabel = getRoleLabel(result.user?.roleKey || result.user?.role || "User");
      await Swal.fire({
        title: `Welcome, ${roleLabel}`,
        text: "Login successful. Redirecting to your dashboard!",
        icon: "success",
        toast: true,
        position: "top-end",
        width: "22rem",
        timer: LOGIN_SUCCESS_ALERT_DURATION_MS,
        timerProgressBar: true,
        showConfirmButton: false,
        allowOutsideClick: false,
        allowEscapeKey: false,
        backdrop: false,
        customClass: {
          popup: "rounded-2xl px-4 py-3",
          title: "text-sm font-semibold text-slate-900",
          htmlContainer: "text-xs text-slate-600",
        },
      });
      onLogin?.(result.user);
    } catch (error) {
      const responseMessage =
        error.response?.data?.message || "Login failed. Please check your account.";
      const invalidCredentials = responseMessage.toLowerCase().includes("invalid username or password")
        || responseMessage.toLowerCase().includes("invalid email or password");
      const message = invalidCredentials ? "Invalid email or password." : responseMessage;

      setServerError(message);

      if (invalidCredentials) {
        Swal.fire({
          title: `Login failed: ${message}`,
          icon: "error",
          toast: true,
          position: "top-end",
          width: "20rem",
          timer: LOGIN_ERROR_ALERT_DURATION_MS,
          timerProgressBar: true,
          showConfirmButton: false,
          allowOutsideClick: false,
          allowEscapeKey: true,
          backdrop: false,
          customClass: {
            popup: "rounded-md px-4 py-3 shadow-lg",
            title: "text-sm font-semibold leading-6 text-slate-700",
          },
        });
      }

      if (error.response?.status === 403 && message.toLowerCase().includes("inactive")) {
        toast.error("This user is inactive.", {
          id: "login-inactive-user",
        });
      }

      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  };

  const handleResetSuccess = ({ identifier, message }) => {
    setForm((current) => ({
      ...current,
      email: identifier || current.email,
      password: "",
    }));
    setErrors({});
    setServerError("");
    setShowPassword(false);
    setForgotMode(false);
    setSuccessMessage(message || "Password reset successful. You can sign in with your new password.");
    refreshCaptcha();
  };

  return (
    <main
      className="login-page relative min-h-screen overflow-hidden bg-slate-950 bg-cover bg-center font-['Aptos','Segoe_UI',sans-serif] text-slate-950"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(13, 95, 91, 0.42) 0%, rgba(15, 23, 42, 0.54) 48%, rgba(2, 6, 23, 0.76) 100%), linear-gradient(180deg, rgba(2, 6, 23, 0.20), rgba(2, 6, 23, 0.54)), url("${backgroundImage}")`,
      }}
    >
      <Toaster position="top-right" />
      <div className="absolute inset-0 bg-gradient-to-br from-teal-900/20 via-transparent to-slate-950/42" />
      <div className="absolute inset-0 bg-gradient-to-t from-teal-950/32 via-transparent to-slate-950/16" />

      <section
        aria-label="MGB HRIS login"
        className="relative z-10 flex min-h-screen items-center justify-center px-4 py-8"
      >
        {forgotMode ? (
          <motion.div
            className="w-full max-w-[430px]"
            initial="hidden"
            animate="visible"
            variants={fadeIn}
            transition={{ duration: 0.45, ease: "easeOut" }}
          >
            <ForgotPassword
              onBack={() => setForgotMode(false)}
              onResetSuccess={handleResetSuccess}
              securitySettings={securitySettings}
            />
          </motion.div>
        ) : (
          <LoginCard
            captchaAnswer={captchaAnswer}
            captchaAnswerTone={captchaAnswerTone}
            captchaEnabled={captchaEnabled}
            captchaPrompt={captchaChallenge.prompt}
            captchaResetSeconds={captchaResetSeconds}
            errors={errors}
            form={form}
            loading={loading}
            rememberMe={rememberMe}
            onCaptchaChange={handleCaptchaChange}
            onFieldChange={updateField}
            onForgotPassword={() => {
              setSuccessMessage("");
              setForgotMode(true);
            }}
            onRememberMeChange={(event) => setRememberMe(event.target.checked)}
            onSubmit={handleSubmit}
            serverError={serverError}
            successMessage={successMessage}
            setShowPassword={setShowPassword}
            showPassword={showPassword}
          />
        )}
      </section>
    </main>
  );
}
