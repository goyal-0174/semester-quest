import type {
  BuildingStage,
  ChapterBuilding,
  KnowledgeState3D,
  SubjectId,
  SubjectIsland,
} from '@/types/archipelago'

export const KNOWLEDGE_STATE_3D_META: Record<
  KnowledgeState3D,
  {
    label: string
    badgeClass: string
    dotColor: string
    summary: string
  }
> = {
  solid: {
    label: 'Solid — Demonstrated',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-900',
    dotColor: '#10B981',
    summary:
      'Recall, teach-back, and delayed application verified; complete multi-storey structure with warm light.',
  },
  fading: {
    label: 'Revisit — Weakening',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-900',
    dotColor: '#D97706',
    summary:
      'Previously mastered floors remain standing, but surface saturation is softening as reassessment becomes due.',
  },
  under_construction: {
    label: 'Under Construction',
    badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-900',
    dotColor: '#F97316',
    summary:
      'Actively studying: visible timber scaffolding, rising walls, and work platforms mark ongoing mastery.',
  },
  dashed_ghost: {
    label: 'Unstudied — Ghost',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-900',
    dotColor: '#38BDF8',
    summary:
      'Not yet assessed: translucent blueprint shell with dashed architectural outlines awaiting initial recall.',
  },
}

export const STAGE_LABELS: Record<BuildingStage, string> = {
  0: 'Level 0 · Not Started',
  1: 'Level 1 · Introduction',
  2: 'Level 2 · Basic Understanding',
  3: 'Level 3 · Application',
  4: 'Level 4 · Testing',
  5: 'Level 5 · Mastered',
}

const CORE_SUBJECT_ISLANDS: SubjectIsland[] = [
  {
    id: 'econometrics',
    name: 'Econometrics Island',
    discipline: 'Empirical Modelling & Statistical Inference',
    semesterLabel: 'Fall 2026 · Core Quantitative',
    detailLevel: 'benchmark',
    worldPosition: [-16, 0.4, 14],
    radius: 10.5,
    seed: 107,
    hasWaterfall: true,
    hasRiver: true,
    observatoryLocalPos: [-7.8, 0.03, -5.8],
    theme: {
      grassTop: '#718164',
      grassRim: '#53664E',
      cliffLight: '#8C8170',
      cliffDark: '#4B4842',
      waterTint: '#7899A0',
      waterFoam: '#DFE7E3',
      accentPrimary: '#61775E',
      accentSecondary: '#B9965F',
      flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'],
    },
    motion: {
      bobSpeed: 0.44,
      bobAmplitude: 0.08,
      driftSpeed: 0.21,
      driftAmplitude: 0.04,
      tiltAmplitude: 0.003,
      phaseOffset: 0.4,
    },
    chapters: [
      {
        id: 'econ-simple-regression',
        subjectId: 'econometrics',
        name: 'Simple Regression',
        shortCode: 'ECN 201',
        topicSummary: 'OLS estimation, Gauss–Markov assumptions, and slope interpretation.',
        state: 'fading',
        stage: 3,
        architecture: 'library',
        localPosition: [-4.6, 0, -2.5],
        rotationY: 0.35,
        recallScore: 72,
        explanationScore: 68,
        applicationScore: 61,
        lastAssessed: '14 days ago',
        nextReassessment: 'Due now (priority #1)',
        attentionReason:
          'Confusion between omitted-variable bias and measurement error weakened your delayed check.',
        repeatedMistakes: [
          'Treating R² alone as proof of causal slope validity',
          'Forgetting zero conditional mean E[u|x] = 0 when interpreting β₁',
        ],
        recommendedActivity: '6-minute Teach-Back & Residual Diagnostic Drill',
        revisionPriority: 96,
        learningPrompt: {
          recallPrompt:
            'Without checking notes, state the key Gauss–Markov assumption that guarantees OLS slope estimates are unbiased, and explain what happens when it fails.',
          recallHint:
            'Think about the relationship between the error term u and the explanatory variable x.',
          teachBackPrompt:
            'Explain to a peer in two sentences why high R² does not imply that β₁ estimates a causal effect.',
          applicationPrompt:
            'A study regresses hourly wage on years of schooling without controlling for ability. Predict the likely sign of the bias on β₁ and why.',
          expectedKeywords: ['conditional', 'error', 'bias', 'unobserved', 'correlation'],
        },
      },
      {
        id: 'econ-multiple-regression',
        subjectId: 'econometrics',
        name: 'Multiple Regression',
        shortCode: 'ECN 202',
        topicSummary: 'Partial effects, multicollinearity, and adjusted goodness-of-fit.',
        state: 'solid',
        stage: 5,
        architecture: 'research_center',
        localPosition: [3.2, 0, 2.2],
        rotationY: -0.45,
        recallScore: 93,
        explanationScore: 90,
        applicationScore: 89,
        lastAssessed: '3 days ago',
        nextReassessment: 'In 12 days',
        attentionReason:
          'Strong ceteris paribus reasoning and variance-inflation factor interpretation.',
        repeatedMistakes: [],
        recommendedActivity: 'Maintained — optional challenge case',
        revisionPriority: 14,
        learningPrompt: {
          recallPrompt:
            'Explain what "ceteris paribus" means mathematically in β₁ when regressing y on x₁ and x₂.',
          recallHint: 'Consider partialling out x₂ from x₁ (Frisch–Waugh–Lovell).',
          teachBackPrompt:
            'Teach why adding an irrelevant regressor increases the variance of other slope estimators.',
          applicationPrompt:
            'Two predictors have correlation 0.96. What happens to standard errors and individual t-statistics?',
          expectedKeywords: ['holding', 'constant', 'variance', 'collinearity', 'partial'],
        },
      },
      {
        id: 'econ-hypothesis-testing',
        subjectId: 'econometrics',
        name: 'Hypothesis Testing',
        shortCode: 'ECN 203',
        topicSummary: 't-tests, F-tests for joint significance, and p-value interpretation.',
        state: 'under_construction',
        stage: 1,
        architecture: 'laboratory',
        localPosition: [-4.2, 0, 3.6],
        rotationY: 0.72,
        recallScore: 54,
        explanationScore: 48,
        applicationScore: null,
        lastAssessed: '2 days ago',
        nextReassessment: 'Active study in progress',
        attentionReason:
          'Scaffolding active: you passed initial t-stat recall, now completing joint F-test application.',
        repeatedMistakes: [
          'Testing joint restrictions using individual t-tests sequentially',
        ],
        recommendedActivity: 'Complete Teach-Back on Restricted vs. Unrestricted SSR',
        revisionPriority: 64,
        learningPrompt: {
          recallPrompt:
            'Write the formula structure of the F-statistic comparing a restricted and unrestricted OLS model.',
          recallHint: 'Compare (SSR_r - SSR_ur) / q against SSR_ur / (n - k - 1).',
          teachBackPrompt:
            'Why can two coefficients be individually insignificant yet jointly significant in an F-test?',
          applicationPrompt:
            'You test H₀: β₂ = 0, β₃ = 0 with n = 120, k = 4, SSR_r = 450, SSR_ur = 410. Compute the F-ratio.',
          expectedKeywords: ['restricted', 'unrestricted', 'joint', 'degrees', 'variance'],
        },
      },
      {
        id: 'econ-heteroskedasticity',
        subjectId: 'econometrics',
        name: 'Heteroskedasticity',
        shortCode: 'ECN 204',
        topicSummary: 'Non-constant error variance, White/BP tests, and robust SEs.',
        state: 'dashed_ghost',
        stage: 0,
        architecture: 'modern_glass',
        localPosition: [0.4, 0, -4.8],
        rotationY: -0.2,
        recallScore: null,
        explanationScore: null,
        applicationScore: null,
        lastAssessed: 'Not yet assessed',
        nextReassessment: 'Start baseline study',
        attentionReason:
          'Unstudied module: initiate first recall to erect foundation scaffolding.',
        repeatedMistakes: [],
        recommendedActivity: 'Initiate Recall Baseline (10 min)',
        revisionPriority: 42,
        learningPrompt: {
          recallPrompt:
            'State whether heteroskedasticity biases OLS coefficient estimates β̂, or biases their standard errors.',
          recallHint: 'Check which Gauss–Markov assumptions affect unbiasedness vs. efficiency/SEs.',
          teachBackPrompt:
            'Explain in plain language why White robust standard errors fix inference without changing β̂.',
          applicationPrompt:
            'A Breusch–Pagan test yields p = 0.003 on household consumption vs. income. What adjustment should you apply?',
          expectedKeywords: ['unbiased', 'variance', 'standard error', 'robust', 'constant'],
        },
      },
      {
        id: 'econ-time-series',
        subjectId: 'econometrics',
        name: 'Time Series',
        shortCode: 'ECN 205',
        topicSummary: 'Stationarity, autocorrelation, lags, and spurious regression.',
        state: 'solid',
        stage: 4,
        architecture: 'spire_tower',
        localPosition: [4.8, 0, -1.8],
        rotationY: -0.8,
        recallScore: 88,
        explanationScore: 85,
        applicationScore: 84,
        lastAssessed: '5 days ago',
        nextReassessment: 'In 9 days',
        attentionReason:
          'Solid grasp of weak dependence; one more delayed application unlocks Stage 5 spire.',
        repeatedMistakes: [],
        recommendedActivity: 'Delayed Transfer Check on First-Differencing',
        revisionPriority: 22,
        learningPrompt: {
          recallPrompt:
            'What are the three defining properties of a covariance-stationary stochastic process?',
          recallHint: 'Constant mean, constant variance, and autocovariance depending only on lag h.',
          teachBackPrompt:
            'Why do two independent random walks frequently produce significant t-stats when regressed on one another?',
          applicationPrompt:
            'If inflation follows an AR(1) with ρ = 0.99, should you estimate in levels or first differences?',
          expectedKeywords: ['mean', 'variance', 'autocovariance', 'spurious', 'unit root'],
        },
      },
    ],
  },
  {
    id: 'microeconomics',
    name: 'Microeconomics Island',
    discipline: 'Incentives, Markets & Strategic Equilibrium',
    semesterLabel: 'Fall 2026 · Core Theory',
    detailLevel: 'standard',
    worldPosition: [16, -1.2, -15],
    radius: 8.6,
    seed: 241,
    hasWaterfall: true,
    hasRiver: false,
    observatoryLocalPos: [7.8, 0.03, -5.8],
    theme: {
      grassTop: '#687A62',
      grassRim: '#4C6250',
      cliffLight: '#8B796A',
      cliffDark: '#4C4641',
      waterTint: '#73959D',
      waterFoam: '#E1E8E4',
      accentPrimary: '#64796A',
      accentSecondary: '#B29462',
      flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'],
    },
    motion: {
      bobSpeed: 0.37,
      bobAmplitude: 0.07,
      driftSpeed: 0.18,
      driftAmplitude: 0.035,
      tiltAmplitude: 0.003,
      phaseOffset: 2.1,
    },
    chapters: [
      {
        id: 'micro-consumer-behaviour',
        subjectId: 'microeconomics',
        name: 'Consumer Behaviour',
        shortCode: 'MIC 101',
        topicSummary: 'Utility maximization, indifference curves, and budget constraints.',
        state: 'solid',
        stage: 4,
        architecture: 'library',
        localPosition: [-3.4, 0, -1.8],
        rotationY: 0.4,
        recallScore: 90,
        explanationScore: 87,
        applicationScore: 86,
        lastAssessed: '4 days ago',
        nextReassessment: 'In 10 days',
        attentionReason: 'Consistent mastery of MRS = Pₓ/Pᵧ tangency conditions.',
        repeatedMistakes: [],
        recommendedActivity: 'Maintained — ready for delayed check',
        revisionPriority: 18,
        learningPrompt: {
          recallPrompt: 'State the interior optimality condition equating MRS and relative prices.',
          recallHint: 'At tangency, the slope of the indifference curve equals the budget line slope.',
          teachBackPrompt: 'Separate substitution and income effects for a price drop on an inferior good.',
          applicationPrompt: 'Predict demand response when MRS > Pₓ/Pᵧ at the current bundle.',
          expectedKeywords: ['marginal', 'utility', 'price', 'substitution', 'income'],
        },
      },
      {
        id: 'micro-elasticity',
        subjectId: 'microeconomics',
        name: 'Elasticity',
        shortCode: 'MIC 102',
        topicSummary: 'Price, cross-price, and income elasticities and tax incidence.',
        state: 'fading',
        stage: 3,
        architecture: 'laboratory',
        localPosition: [2.8, 0, -2.1],
        rotationY: -0.5,
        recallScore: 69,
        explanationScore: 65,
        applicationScore: 59,
        lastAssessed: '13 days ago',
        nextReassessment: 'Due now (priority #1)',
        attentionReason:
          'Tax-incidence share formula needs reinforcement against inelastic vs. elastic slopes.',
        repeatedMistakes: [
          'Confusing slope ΔP/ΔQ with point elasticity (ΔQ/ΔP)·(P/Q)',
        ],
        recommendedActivity: '5-minute Elasticity & Tax Incidence Drill',
        revisionPriority: 91,
        learningPrompt: {
          recallPrompt: 'Define own-price elasticity of demand and relate |ε| > 1 to total revenue.',
          recallHint: 'Elastic demand means percentage quantity change exceeds percentage price change.',
          teachBackPrompt: 'Explain why the less elastic side of the market bears more of a per-unit tax.',
          applicationPrompt: 'If |ε_D| = 0.4 and ε_S = 1.6, which side bears most of a $2 excise tax?',
          expectedKeywords: ['percentage', 'revenue', 'inelastic', 'burden', 'incidence'],
        },
      },
      {
        id: 'micro-production-theory',
        subjectId: 'microeconomics',
        name: 'Production Theory',
        shortCode: 'MIC 103',
        topicSummary: 'Isoquants, returns to scale, and long-run cost minimization.',
        state: 'under_construction',
        stage: 2,
        architecture: 'research_center',
        localPosition: [-2.6, 0, 2.7],
        rotationY: 0.2,
        recallScore: 71,
        explanationScore: 62,
        applicationScore: null,
        lastAssessed: 'Yesterday',
        nextReassessment: 'Active study',
        attentionReason: 'Ground floor complete; working through diminishing MRTS applications.',
        repeatedMistakes: ['Mixing diminishing marginal product with decreasing returns to scale'],
        recommendedActivity: 'Apply Cost Minimization to Cobb–Douglas',
        revisionPriority: 58,
        learningPrompt: {
          recallPrompt: 'Distinguish diminishing marginal returns from decreasing returns to scale.',
          recallHint: 'One varies a single input; the other scales all inputs proportionally.',
          teachBackPrompt: 'Why must MP_L / w equal MP_K / r at a cost-minimizing bundle?',
          applicationPrompt: 'Test returns to scale for Q = 4 K^0.6 L^0.5.',
          expectedKeywords: ['proportional', 'isocost', 'marginal', 'scale', 'input'],
        },
      },
      {
        id: 'micro-market-structures',
        subjectId: 'microeconomics',
        name: 'Market Structures',
        shortCode: 'MIC 104',
        topicSummary: 'Perfect competition, monopoly deadweight loss, and Cournot oligopoly.',
        state: 'solid',
        stage: 5,
        architecture: 'spire_tower',
        localPosition: [3.2, 0, 2.4],
        rotationY: -0.35,
        recallScore: 95,
        explanationScore: 92,
        applicationScore: 91,
        lastAssessed: '2 days ago',
        nextReassessment: 'In 14 days',
        attentionReason: 'Landmark mastery across Cournot and Bertrand equilibrium derivations.',
        repeatedMistakes: [],
        recommendedActivity: 'Maintained',
        revisionPriority: 10,
        learningPrompt: {
          recallPrompt: 'State the Cournot best-response intuition for two symmetric duopolists.',
          recallHint: 'Each firm sets MR = MC taking the rival quantity as given.',
          teachBackPrompt: 'Why does monopoly MR lie strictly below the linear demand curve?',
          applicationPrompt: 'Compare price and total output across monopoly, Cournot, and competition.',
          expectedKeywords: ['marginal', 'revenue', 'best response', 'deadweight', 'output'],
        },
      },
      {
        id: 'micro-welfare-economics',
        subjectId: 'microeconomics',
        name: 'Welfare Economics',
        shortCode: 'MIC 105',
        topicSummary: 'Pareto efficiency, Edgeworth box, and externalities.',
        state: 'dashed_ghost',
        stage: 0,
        architecture: 'modern_glass',
        localPosition: [0.1, 0, -4.1],
        rotationY: 0.1,
        recallScore: null,
        explanationScore: null,
        applicationScore: null,
        lastAssessed: 'Not yet assessed',
        nextReassessment: 'Start baseline study',
        attentionReason: 'Module scheduled next week; blueprint ready for recall.',
        repeatedMistakes: [],
        recommendedActivity: 'Initiate Recall Baseline',
        revisionPriority: 36,
        learningPrompt: {
          recallPrompt: 'State the First Fundamental Theorem of Welfare Economics and its key assumptions.',
          recallHint: 'Complete markets, price-taking, and absence of externalities.',
          teachBackPrompt: 'Explain how a Pigouvian tax internalizes a negative production externality.',
          applicationPrompt: 'Locate the contract curve inside an Edgeworth exchange box.',
          expectedKeywords: ['pareto', 'competitive', 'externality', 'social', 'efficiency'],
        },
      },
    ],
  },
  {
    id: 'mathematics',
    name: 'Mathematics Island',
    discipline: 'Analysis, Linear Spaces & Optimization',
    semesterLabel: 'Fall 2026 · Foundations',
    detailLevel: 'standard',
    worldPosition: [16, 1.3, 14],
    radius: 8.6,
    seed: 389,
    hasWaterfall: true,
    hasRiver: false,
    observatoryLocalPos: [7.8, 0.03, 5.8],
    theme: {
      grassTop: '#6B7D72',
      grassRim: '#4E6258',
      cliffLight: '#827B70',
      cliffDark: '#454844',
      waterTint: '#6E909E',
      waterFoam: '#E0E7E6',
      accentPrimary: '#687B86',
      accentSecondary: '#B3945F',
      flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'],
    },
    motion: {
      bobSpeed: 0.41,
      bobAmplitude: 0.07,
      driftSpeed: 0.19,
      driftAmplitude: 0.035,
      tiltAmplitude: 0.003,
      phaseOffset: 4.3,
    },
    chapters: [
      {
        id: 'math-calculus',
        subjectId: 'mathematics',
        name: 'Calculus',
        shortCode: 'MAT 101',
        topicSummary: 'Multivariable gradients, Jacobians, and Taylor approximations.',
        state: 'solid',
        stage: 5,
        architecture: 'library',
        localPosition: [-3.2, 0, -2.1],
        rotationY: 0.25,
        recallScore: 94,
        explanationScore: 91,
        applicationScore: 92,
        lastAssessed: '3 days ago',
        nextReassessment: 'In 13 days',
        attentionReason: 'Consistent chain-rule and directional derivative fluency.',
        repeatedMistakes: [],
        recommendedActivity: 'Maintained',
        revisionPriority: 12,
        learningPrompt: {
          recallPrompt: 'Relate the gradient vector ∇f(x) to the direction of steepest ascent.',
          recallHint: 'Use the dot product ∇f · u = ||∇f|| cos(θ).',
          teachBackPrompt: 'Explain geometrically what the Hessian matrix captures near a stationary point.',
          applicationPrompt: 'Write the 2nd-order Taylor approximation of f(x, y) around (0, 0).',
          expectedKeywords: ['gradient', 'orthogonal', 'hessian', 'curvature', 'directional'],
        },
      },
      {
        id: 'math-linear-algebra',
        subjectId: 'mathematics',
        name: 'Linear Algebra',
        shortCode: 'MAT 102',
        topicSummary: 'Eigenvalues, projections, rank-nullity, and positive definiteness.',
        state: 'solid',
        stage: 4,
        architecture: 'modern_glass',
        localPosition: [3.1, 0, -1.8],
        rotationY: -0.45,
        recallScore: 87,
        explanationScore: 84,
        applicationScore: 83,
        lastAssessed: '6 days ago',
        nextReassessment: 'In 8 days',
        attentionReason: 'Strong projection matrix derivation P = X(XᵀX)⁻¹Xᵀ.',
        repeatedMistakes: [],
        recommendedActivity: 'Delayed check on spectral decomposition',
        revisionPriority: 24,
        learningPrompt: {
          recallPrompt: 'State the Rank–Nullity Theorem for an m × n matrix A.',
          recallHint: 'rank(A) + nullity(A) equals the number of columns.',
          teachBackPrompt: 'Explain why symmetric real matrices always have orthogonal eigenvectors.',
          applicationPrompt: 'Show that P = X(XᵀX)⁻¹Xᵀ is idempotent (P² = P).',
          expectedKeywords: ['rank', 'nullity', 'orthogonal', 'eigenvalue', 'projection'],
        },
      },
      {
        id: 'math-probability',
        subjectId: 'mathematics',
        name: 'Probability',
        shortCode: 'MAT 103',
        topicSummary: 'Conditional expectation, Bayes theorem, and convergence modes.',
        state: 'under_construction',
        stage: 2,
        architecture: 'laboratory',
        localPosition: [-2.9, 0, 2.5],
        rotationY: 0.55,
        recallScore: 74,
        explanationScore: 66,
        applicationScore: null,
        lastAssessed: '1 day ago',
        nextReassessment: 'Active study',
        attentionReason: 'Working through Law of Iterated Expectations proofs.',
        repeatedMistakes: ['Dropping conditioning set inside E[E[Y|X]]'],
        recommendedActivity: 'Apply Law of Total Variance to hierarchical model',
        revisionPriority: 62,
        learningPrompt: {
          recallPrompt: 'State the Law of Iterated Expectations and the Law of Total Variance.',
          recallHint: 'Var(Y) = E[Var(Y|X)] + Var(E[Y|X]).',
          teachBackPrompt: 'Contrast convergence in probability with convergence in distribution.',
          applicationPrompt: 'Decompose variance when group means differ across clusters.',
          expectedKeywords: ['expectation', 'variance', 'conditional', 'probability', 'distribution'],
        },
      },
      {
        id: 'math-optimisation',
        subjectId: 'mathematics',
        name: 'Optimisation',
        shortCode: 'MAT 104',
        topicSummary: 'Lagrange multipliers, KKT conditions, and convex duality.',
        state: 'fading',
        stage: 3,
        architecture: 'spire_tower',
        localPosition: [2.8, 0, 2.6],
        rotationY: -0.6,
        recallScore: 70,
        explanationScore: 63,
        applicationScore: 58,
        lastAssessed: '16 days ago',
        nextReassessment: 'Due now (priority #1)',
        attentionReason:
          'Complementary slackness signs in inequality KKT problems need a quick retrieval pass.',
        repeatedMistakes: [
          'Forgetting dual feasibility λ ≥ 0 on inequality constraints',
        ],
        recommendedActivity: '7-minute KKT Complementary Slackness Review',
        revisionPriority: 93,
        learningPrompt: {
          recallPrompt: 'List the four KKT optimality conditions for a constrained minimization problem.',
          recallHint: 'Stationarity, primal feasibility, dual feasibility, complementary slackness.',
          teachBackPrompt: 'Explain intuitively why λᵢ gᵢ(x*) = 0 holds at an optimum.',
          applicationPrompt: 'Solve max xy subject to x + 2y ≤ 12, x ≥ 0, y ≥ 0.',
          expectedKeywords: ['lagrangian', 'slackness', 'feasible', 'gradient', 'multiplier'],
        },
      },
      {
        id: 'math-differential-equations',
        subjectId: 'mathematics',
        name: 'Differential Equations',
        shortCode: 'MAT 105',
        topicSummary: 'Linear ODE systems, phase portraits, and stability.',
        state: 'dashed_ghost',
        stage: 0,
        architecture: 'research_center',
        localPosition: [0.0, 0, -4.0],
        rotationY: 0.15,
        recallScore: null,
        explanationScore: null,
        applicationScore: null,
        lastAssessed: 'Not yet assessed',
        nextReassessment: 'Start baseline study',
        attentionReason: 'Upcoming module; blueprint awaiting first recall.',
        repeatedMistakes: [],
        recommendedActivity: 'Initiate Recall Baseline',
        revisionPriority: 34,
        learningPrompt: {
          recallPrompt: 'How do eigenvalues of A classify stability of x′ = Ax?',
          recallHint: 'Look at the signs of the real parts of eigenvalues.',
          teachBackPrompt: 'Explain what a saddle path means in a 2D phase diagram.',
          applicationPrompt: 'Classify equilibrium of A = [[-2, 1], [0, -3]].',
          expectedKeywords: ['eigenvalue', 'real', 'negative', 'saddle', 'stability'],
        },
      },
    ],
  },
]

const macroTopics = [
  ['National Income Accounting', 'MAC 201', 'GDP measurement, value added, and real versus nominal output.'],
  ['Aggregate Demand & Supply', 'MAC 202', 'Output gaps, price adjustment, and short-run equilibrium.'],
  ['Monetary Policy', 'MAC 203', 'Policy rates, transmission channels, and inflation expectations.'],
  ['Fiscal Multipliers', 'MAC 204', 'Government spending, taxation, and the multiplier process.'],
  ['Open-Economy Macroeconomics', 'MAC 205', 'Exchange rates, capital flows, and the balance of payments.'],
]

const macroSource = CORE_SUBJECT_ISLANDS.find((island) => island.id === 'econometrics')!
const macroeconomicsIsland: SubjectIsland = {
  ...macroSource,
  id: 'macroeconomics',
  name: 'Macroeconomics Island',
  discipline: 'National Output, Policy & Global Systems',
  semesterLabel: 'Fall 2026 · Core Theory',
  detailLevel: 'standard',
  worldPosition: [-16, -0.6, -15],
  radius: 8.8,
  seed: 517,
  observatoryLocalPos: [-7.8, 0.03, 5.8],
  theme: {
    grassTop: '#758265', grassRim: '#53624B', cliffLight: '#8C8273', cliffDark: '#4C4944',
    waterTint: '#76949A', waterFoam: '#DFE7E3', accentPrimary: '#9B8059', accentSecondary: '#73887E',
    flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'],
  },
  chapters: macroSource.chapters.map((chapter, index) => {
    const [name, shortCode, topicSummary] = macroTopics[index]
    const concepts = [
      ['output', 'value', 'nominal', 'real', 'production'],
      ['aggregate', 'output', 'price', 'demand', 'supply'],
      ['interest', 'inflation', 'expectations', 'policy', 'rate'],
      ['multiplier', 'spending', 'tax', 'fiscal', 'income'],
      ['exchange', 'capital', 'current', 'balance', 'currency'],
    ][index]
    return {
      ...chapter,
      id: `macro-${index + 1}`,
      subjectId: 'macroeconomics' as const,
      name,
      shortCode,
      topicSummary,
      state: (['solid', 'fading', 'under_construction', 'solid', 'dashed_ghost'] as const)[index],
      stage: ([4, 3, 2, 5, 0] as const)[index],
      localPosition: chapter.localPosition,
      recallScore: ([84, 68, 72, 92, null] as const)[index],
      explanationScore: ([81, 64, 66, 89, null] as const)[index],
      applicationScore: ([79, 58, null, 88, null] as const)[index],
      lastAssessed: (['5 days ago', '15 days ago', 'Yesterday', '3 days ago', 'Not yet assessed'])[index],
      nextReassessment: (['In 9 days', 'Due now', 'Active study', 'In 12 days', 'Start baseline study'])[index],
      attentionReason: `${name} is tracked with illustrative sample learning data.`,
      repeatedMistakes: index === 1 ? ['Confusing a movement along AD with a shift in aggregate demand'] : [],
      recommendedActivity: index === 1 ? 'Review the AD–AS adjustment sequence' : 'Retrieve the core model, then apply it to a new case',
      revisionPriority: ([28, 89, 57, 16, 34] as const)[index],
      learningPrompt: {
        recallPrompt: `Without notes, explain one central idea in ${name.toLowerCase()} and identify the key variables.`,
        recallHint: `Start with the relationship between ${concepts[0]} and ${concepts[1]}.`,
        teachBackPrompt: `Explain ${name.toLowerCase()} to a classmate, including the mechanism and one important assumption.`,
        applicationPrompt: `Apply the ${concepts[0]} framework to a new policy or market scenario and predict the direction of change.`,
        expectedKeywords: concepts,
      },
    }
  }),
}

export const INITIAL_SUBJECT_ISLANDS: SubjectIsland[] = [
  ...CORE_SUBJECT_ISLANDS,
  macroeconomicsIsland,
].map((island) => ({
  ...island,
  chapters: island.chapters.map((chapter) => ({
    ...chapter,
    needsRevision: chapter.needsRevision ?? chapter.state === 'fading',
    revisionHistory: chapter.revisionHistory ?? (chapter.state === 'fading'
      ? [{ date: chapter.lastAssessed, reason: chapter.attentionReason, score: meanDemonstratedScore(chapter) }]
      : []),
  })),
}))

/** An unstudied blueprint is never evidence of weak mastery or a revision need. */
export function hasDemonstratedEvidence(chapter: ChapterBuilding): boolean {
  return chapter.state !== 'dashed_ghost' && chapter.stage > 0 && [
    chapter.recallScore,
    chapter.explanationScore,
    chapter.applicationScore,
  ].some((score) => score !== null)
}

function meanDemonstratedScore(chapter: ChapterBuilding): number {
  const scores = [chapter.recallScore, chapter.explanationScore, chapter.applicationScore]
    .filter((score): score is number => score !== null)
  return scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 100
}

/**
 * Picks an evidence-bearing chapter for revision. Priority leads the ranking, with
 * lower demonstrated assessment scores breaking close cases; unstudied blueprints
 * remain a separate baseline-study path and can never hijack the observatory.
 */
export function getSpotlightTarget(
  island: SubjectIsland,
  requestedChapterId?: string | null,
): ChapterBuilding | null {
  const eligible = island.chapters.filter((chapter) => hasDemonstratedEvidence(chapter) && (chapter.needsRevision || (chapter.revisionHistory?.length ?? 0) > 0 || chapter.state === 'fading'))
  const requested = eligible.find((chapter) => chapter.id === requestedChapterId)
  if (requested) return requested

  return [...eligible].sort((a, b) => {
    const scoreA = meanDemonstratedScore(a)
    const scoreB = meanDemonstratedScore(b)
    const revisionA = a.needsRevision ? 18 : 0
    const revisionB = b.needsRevision ? 18 : 0
    const historyA = Math.min(15, (a.revisionHistory?.length ?? 0) * 3)
    const historyB = Math.min(15, (b.revisionHistory?.length ?? 0) * 3)
    const misconceptionA = Math.min(15, a.repeatedMistakes.length * 5)
    const misconceptionB = Math.min(15, b.repeatedMistakes.length * 5)
    const needA = a.revisionPriority * 0.42 + (100 - scoreA) * 0.38 + revisionA + historyA + misconceptionA
    const needB = b.revisionPriority * 0.42 + (100 - scoreB) * 0.38 + revisionB + historyB + misconceptionB
    return needB - needA || scoreA - scoreB || b.revisionPriority - a.revisionPriority
  })[0] ?? null
}

/**
 * Deterministic prototype progression rule:
 * Only genuine demonstrated milestones (Recall / Teach-Back / Application) advance floors.
 */
export function advanceChapterMilestone(
  chapter: ChapterBuilding,
  milestone: 'recall' | 'teach_back' | 'application' | 'prove_it',
): ChapterBuilding {
  if (milestone === 'prove_it') {
    return {
      ...chapter,
      stage: 5,
      state: 'solid',
      needsRevision: false,
      recallScore: Math.max(chapter.recallScore ?? 0, 88),
      lastAssessed: 'Just now · delayed check',
      nextReassessment: 'In 30 days',
      attentionReason: 'A delayed, source-free recall check was passed.',
      recommendedActivity: 'Maintain through a later retrieval check',
      revisionPriority: 10,
    }
  }

  if (milestone === 'recall') {
    const nextStage = Math.max(chapter.stage, 2) as BuildingStage
    return {
      ...chapter,
      stage: nextStage,
      state: chapter.state === 'solid' ? 'solid' : 'under_construction',
      needsRevision: chapter.needsRevision,
      recallScore: Math.max(chapter.recallScore ?? 0, 82),
      lastAssessed: 'Just now',
      nextReassessment: 'Teach-back step ready',
      attentionReason: 'Independent recall demonstrated; floor erected.',
      revisionPriority: Math.max(25, chapter.revisionPriority - 30),
    }
  }

  if (milestone === 'teach_back') {
    const nextStage = Math.max(chapter.stage, 3) as BuildingStage
    return {
      ...chapter,
      stage: nextStage,
      state: chapter.state === 'solid' ? 'solid' : 'under_construction',
      needsRevision: chapter.needsRevision,
      explanationScore: Math.max(chapter.explanationScore ?? 0, 86),
      lastAssessed: 'Just now',
      nextReassessment: 'In 7 days (delayed check)',
      attentionReason: 'Teach-back clarity verified; structure strengthened.',
      revisionPriority: Math.max(15, chapter.revisionPriority - 45),
    }
  }

  const nextStage = Math.min(5, Math.max(chapter.stage + 1, 4)) as BuildingStage
  return {
    ...chapter,
    stage: nextStage,
    state: chapter.state === 'solid' ? 'solid' : 'under_construction',
    needsRevision: chapter.needsRevision,
    recallScore: Math.max(chapter.recallScore ?? 0, 88),
    explanationScore: Math.max(chapter.explanationScore ?? 0, 88),
    applicationScore: Math.max(chapter.applicationScore ?? 0, 90),
    lastAssessed: 'Just now',
    nextReassessment: 'Delayed source-free check follows the retention interval',
    attentionReason: 'Application demonstrated; delayed retention still needs a source-free check.',
    recommendedActivity: 'Complete Prove It after the retention interval',
    revisionPriority: 30,
  }
}

export function getSubjectLabel(id: SubjectId): string {
  return INITIAL_SUBJECT_ISLANDS.find((i) => i.id === id)?.name ?? id
}
