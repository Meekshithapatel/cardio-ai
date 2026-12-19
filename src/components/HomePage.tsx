import { ArrowRight, BarChart3, ShieldCheck, Activity, FileSearch, Menu, X } from 'lucide-react';
import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { BrandLogo } from './BrandLogo.tsx';
import { DisclaimerBanner } from './DisclaimerBanner.tsx';
import type { ModelsMetadata } from '../types.ts';

interface HomePageProps {
  modelsMetadata: ModelsMetadata | null;
  onGetStarted: () => void;
  onSignIn: () => void;
  onQuickDemo?: () => void;
}

export function HomePage({ modelsMetadata, onGetStarted, onSignIn }: HomePageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const chartData = modelsMetadata
    ? [
        {
          model: 'Random Forest',
          Accuracy: modelsMetadata.metrics.random_forest.accuracy,
          'F1 Score': modelsMetadata.metrics.random_forest.f1,
          'ROC-AUC': modelsMetadata.metrics.random_forest.rocAuc,
        },
        {
          model: 'Logistic Regression',
          Accuracy: modelsMetadata.metrics.logistic_regression.accuracy,
          'F1 Score': modelsMetadata.metrics.logistic_regression.f1,
          'ROC-AUC': modelsMetadata.metrics.logistic_regression.rocAuc,
        },
        {
          model: 'SVM',
          Accuracy: modelsMetadata.metrics.svm.accuracy,
          'F1 Score': modelsMetadata.metrics.svm.f1,
          'ROC-AUC': modelsMetadata.metrics.svm.rocAuc,
        },
      ]
    : [];

  const bestModel = modelsMetadata?.selectedModel;
  const bestMetrics =
    modelsMetadata && bestModel ? modelsMetadata.metrics[bestModel.key] : null;

  return (
    <div className="min-h-screen bg-[#F6F9FC] text-[#0F2942] flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#D8E6F2]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <BrandLogo onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#about"
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#models"
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              Models
            </a>
            <button
              type="button"
              onClick={onSignIn}
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#163A5F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 text-[#0F2942] rounded-lg hover:bg-[#ECF3F9]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#D8E6F2] bg-white px-6 py-4 space-y-3">
            <a
              href="#about"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700"
            >
              Overview
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700"
            >
              How It Works
            </a>
            <a
              href="#models"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700"
            >
              Models
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onSignIn();
              }}
              className="block w-full text-left py-2 text-sm font-medium text-slate-700"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onGetStarted();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-lg"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="bg-white border-b border-[#D8E6F2]">
          <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#0D9488] tracking-wide mb-4">
                  Academic Major Project · Clinical Decision Support
                </p>
                <h1 className="text-[clamp(2.25rem,3.8vw,3.5rem)] leading-[1.1] font-bold tracking-tight text-[#0F2942] mb-5">
                  AI-Based Heart Disease Risk Prediction and Explainable Decision Support
                </h1>
                <p className="text-base lg:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                  Evaluate cardiovascular risk across 11 routine clinical parameters using trained
                  machine learning models paired with transparent SHAP feature explanations so every
                  risk estimate is easy to inspect and understand.
                </p>
                <div className="flex flex-wrap items-center gap-4 mb-8">
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Get Started
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0F2942] border border-[#D8E6F2] rounded-lg hover:bg-[#ECF3F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sign In to Dashboard
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>UCI Heart Disease Dataset</span>
                  <span aria-hidden="true">·</span>
                  <span>Logistic Regression, Random Forest &amp; SVM</span>
                  <span aria-hidden="true">·</span>
                  <span>SHAP Explanations</span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative w-full h-72 sm:h-96 lg:h-full min-h-[360px] rounded-2xl overflow-hidden bg-gradient-to-br from-[#ECF3F9] to-[#D8E6F2] border border-[#D8E6F2]">
                  <img
                    src="/src/assets/images/hero_cardiac_care_1797682944731.jpg"
                    alt="Modern cardiology clinic workstation with glass anatomical heart sculpture"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#091B2D]/45 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-5 left-5 right-5 text-white">
                    <p className="text-xs font-medium text-teal-100">
                      Transparent Risk Attribution
                    </p>
                    <p className="text-sm font-semibold leading-snug">
                      Every prediction shows the exact clinical factors increasing or decreasing
                      estimated risk.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width Key Metrics Strip */}
            <div className="mt-12 pt-8 border-t border-[#D8E6F2] grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="font-mono tabular-nums text-2xl lg:text-3xl font-semibold text-[#0F2942]">
                  {modelsMetadata ? modelsMetadata.dataset.totalRecords : 920}
                </p>
                <p className="text-sm text-slate-600 mt-1">Real UCI patient records</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-2xl lg:text-3xl font-semibold text-[#0D9488]">
                  {bestMetrics ? `${bestMetrics.rocAuc}%` : '93.4%'}
                </p>
                <p className="text-sm text-slate-600 mt-1">Best test ROC-AUC score</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-2xl lg:text-3xl font-semibold text-[#0F2942]">
                  3 Models
                </p>
                <p className="text-sm text-slate-600 mt-1">Compared on held-out split</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-2xl lg:text-3xl font-semibold text-[#0F2942]">
                  11 Inputs
                </p>
                <p className="text-sm text-slate-600 mt-1">Standard clinical parameters</p>
              </div>
            </div>
          </div>
        </section>

        {/* About the Project */}
        <section id="about" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-gradient-to-br from-[#ECF3F9] to-[#D8E6F2] border border-[#D8E6F2]">
                <img
                  src="/src/assets/images/clinical_review_scene_1797682944119.jpg"
                  alt="Stethoscope beside clinical tablet displaying waveform analysis"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-semibold text-[#0D9488]">About the Project</p>
              <h2 className="text-3xl lg:text-4xl font-bold tracking-tight text-[#0F2942]">
                Moving beyond black-box heart disease scores
              </h2>
              <p className="text-slate-600 leading-relaxed max-w-2xl">
                Traditional prediction prototypes return a bare percentage without explaining why
                the model reached that outcome. CardioLens XAI pairs real scikit-learn-equivalent
                classification pipelines trained on the combined UCI Heart Disease cohorts
                (Cleveland, Hungarian, Switzerland, and VA Long Beach) with Shapley Additive
                exPlanations (SHAP).
              </p>
              <p className="text-slate-600 leading-relaxed max-w-2xl">
                For each submitted assessment, the platform computes the calibrated probability,
                assigns a clear risk category (Low, Moderate, or High), and breaks down exactly
                which clinical readings pushed the prediction upward or downward relative to the
                cohort baseline.
              </p>
              <div className="pt-2">
                <DisclaimerBanner compact />
              </div>
            </div>
          </div>
        </section>

        {/* How the System Works */}
        <section id="how-it-works" className="bg-white border-y border-[#D8E6F2]">
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold text-[#0D9488] mb-2">How the System Works</p>
              <h2 className="text-3xl lg:text-4xl font-bold tracking-tight text-[#0F2942]">
                From clinical measurements to understandable explanation
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                {
                  step: '01',
                  title: 'Enter Clinical Profile',
                  desc: 'Submit 11 standard parameters including age, blood pressure, cholesterol, ECG results, max heart rate, angina, and ST slope.',
                  icon: Activity,
                },
                {
                  step: '02',
                  title: 'Preprocess & Validate',
                  desc: 'Inputs are validated within safe clinical ranges, one-hot encoded, and standardized using the training-set scaler.',
                  icon: ShieldCheck,
                },
                {
                  step: '03',
                  title: 'Predict Risk Probability',
                  desc: 'The selected best-performing ML classifier calculates calibrated risk probability and Low, Moderate, or High category.',
                  icon: BarChart3,
                },
                {
                  step: '04',
                  title: 'Explain with SHAP',
                  desc: 'Shapley feature attributions reveal the exact risk-increasing and protective factors in clear, plain language.',
                  icon: FileSearch,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="border border-[#D8E6F2] rounded-2xl p-6 bg-[#F9FBFD] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <span className="font-mono text-sm font-semibold text-[#0D9488]">
                          {item.step}
                        </span>
                        <Icon className="w-5 h-5 text-[#163A5F]" />
                      </div>
                      <h3 className="text-lg font-semibold text-[#0F2942] mb-2">{item.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Model Performance Comparison */}
        <section id="models" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold text-[#0D9488]">Model Selection</p>
              <h2 className="text-3xl font-bold tracking-tight text-[#0F2942]">
                Evaluated across three supervised algorithms
              </h2>
              <p className="text-sm lg:text-base text-slate-600 leading-relaxed">
                All three classifiers are trained on the same stratified 80/20 split of 920 UCI
                clinical records with median imputation and feature scaling fit solely on the
                training fold. The system selects{' '}
                <strong className="font-semibold text-[#0F2942]">
                  {bestModel ? bestModel.name : 'Random Forest'}
                </strong>{' '}
                as the primary model based on highest held-out ROC-AUC.
              </p>

              {modelsMetadata && (
                <div className="pt-4 border-t border-[#D8E6F2] space-y-3 text-sm">
                  {(['random_forest', 'logistic_regression', 'svm'] as const).map((key) => {
                    const m = modelsMetadata.metrics[key];
                    const isBest = key === modelsMetadata.selectedModel.key;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"
                      >
                        <div>
                          <p className="font-medium text-[#0F2942]">
                            {m.name}
                            {isBest && (
                              <span className="ml-2 text-xs font-medium text-[#0D9488]">
                                · Selected
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            Recall {m.recall}% · Precision {m.precision}%
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#0F2942]">
                          {m.rocAuc}% AUC
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white border border-[#D8E6F2] rounded-2xl p-6">
              <div className="mb-5">
                <h3 className="text-base font-semibold text-[#0F2942]">
                  Held-Out Test Set Comparison (%)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Evaluated on {modelsMetadata?.dataset.testRecords ?? 184} unseen patient records
                </p>
              </div>
              <div className="h-72 w-full">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="model" tick={{ fill: '#334155', fontSize: 12 }} />
                      <YAxis domain={[70, 100]} tick={{ fill: '#64748B', fontSize: 12 }} />
                      <Tooltip
                        formatter={(val) => `${val}%`}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #D8E6F2',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Accuracy" fill="#0F2942" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="F1 Score" fill="#2B6CB0" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="ROC-AUC" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    Loading evaluation metrics...
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom CTA */}
          <div className="mt-16 bg-[#0F2942] rounded-2xl p-8 lg:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-white">
            <div className="max-w-xl">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight mb-2">
                Ready to run an explainable risk assessment?
              </h2>
              <p className="text-sm lg:text-base text-slate-300 leading-relaxed">
                Create an account to submit clinical inputs, inspect SHAP feature contributions, and
                keep your prediction history securely saved.
              </p>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#091B2D] bg-[#2DD4BF] rounded-lg hover:bg-[#5EEAD4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Assessment
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#D8E6F2]">
        <div className="max-w-7xl mx-auto px-6 py-10 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <BrandLogo />
            <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
              <a href="#about" className="hover:text-[#0F2942]">
                Overview
              </a>
              <a href="#how-it-works" className="hover:text-[#0F2942]">
                How It Works
              </a>
              <a href="#models" className="hover:text-[#0F2942]">
                Model Metrics
              </a>
              <button type="button" onClick={onSignIn} className="hover:text-[#0F2942] cursor-pointer">
                Sign In
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500 border-t border-slate-100 pt-5 leading-relaxed">
            © {new Date().getFullYear()} CardioLens XAI — Academic Major Project for Heart Disease
            Risk Prediction and Explainable Decision Support. For educational and research use only;
            not a certified medical device or diagnostic tool.
          </p>
        </div>
      </footer>
    </div>
  );
}
