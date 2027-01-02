import inspect
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.neighbors import KDTree
from catalog import OPPORTUNITIES, ROLES

_LR_HAS_ALPHA = "alpha" in inspect.signature(LogisticRegression.__init__).parameters


def _logreg(c_val, **kwargs):
    if _LR_HAS_ALPHA:
        return LogisticRegression(alpha=1.0 / c_val, **kwargs)
    return LogisticRegression(C=c_val, **kwargs)


POSITIONS = list(ROLES)
YEARS = (1, 3, 5, 10)
METHODS = ["Ridge", "Boost", "Peers", "Age", "Trend", "Last"]
MAX_WEEKS = 18

AGE_IDX = 0
AGE_SQ_IDX = 1
EXP_IDX = 2
WEEKS_IDX = 3
HAS_WEEKLY_IDX = 4
PROD_IDX = 5
PRIOR_EMA_IDX = 6
SLOPE_IDX = 7
PEAK_IDX = 8
PEAK_RATIO_IDX = 9
ACTIVE_IDX = 10
MEASURED_IDX = 11
DRAFT_LOG_IDX = 12
IS_DRAFTED_IDX = 13
SNAP_IDX = 14
HAS_SNAPS_IDX = 15
RATE_IDX = 16
EPA_IDX = 17
HAS_EPA_IDX = 18
OPP_SHARE_IDX = 19
PRIOR_WEEKS_IDX = 20
BOUNCE_IDX = 21
CAP_IDX = 22
HAS_CAP_IDX = 23
POS_IDX = 24
N_FEATURES = 25

ERA_GATES = [
    (HAS_WEEKLY_IDX, [WEEKS_IDX, HAS_WEEKLY_IDX, PRIOR_WEEKS_IDX, BOUNCE_IDX]),
    (HAS_SNAPS_IDX, [SNAP_IDX, HAS_SNAPS_IDX]),
    (HAS_EPA_IDX, [EPA_IDX, HAS_EPA_IDX]),
    (HAS_CAP_IDX, [CAP_IDX, HAS_CAP_IDX]),
]

TYPICAL_RATES = {
    "passing_yards": 7.0, "rushing_yards": 4.3, "receiving_yards": 8.0,
    "fg_made": 0.84, "pt_yards": 45.0, "kickoff_return_yards": 23.0,
    "punt_return_yards": 9.5, "def_sacks": 0.5, "def_tackles_solo": 4.0,
    "def_pass_defended": 0.7,
}
OPP_SCALES = {
    "attempts": 500.0, "carries": 240.0, "targets": 120.0, "fg_att": 34.0,
    "pt_att": 75.0, "kickoff_returns": 30.0, "punt_returns": 30.0, "games": 17.0,
}

DRIVER_GROUPS = [
    ("timeline", "Age & Experience", "年龄与经验", [AGE_IDX, AGE_SQ_IDX, EXP_IDX]),
    ("production", "Production & Peak", "产量与巅峰", [PROD_IDX, PRIOR_EMA_IDX, SLOPE_IDX, PEAK_IDX, PEAK_RATIO_IDX]),
    ("workload", "Workload & Availability", "出勤与负荷", [WEEKS_IDX, HAS_WEEKLY_IDX, ACTIVE_IDX, SNAP_IDX, HAS_SNAPS_IDX, PRIOR_WEEKS_IDX, BOUNCE_IDX]),
    ("efficiency", "Efficiency & Usage", "效率与球权", [RATE_IDX, EPA_IDX, HAS_EPA_IDX, OPP_SHARE_IDX]),
    ("draft_contract", "Draft & Contract", "选秀与合同", [DRAFT_LOG_IDX, IS_DRAFTED_IDX, CAP_IDX, HAS_CAP_IDX]),
]

PEER_COLS = [0, 2, 3, 5, 6, 8, 10, 14]


def _apply_mask(X, drop_cols):
    if not drop_cols:
        return X
    out = X.copy()
    for c in drop_cols:
        out[:, c] = -1.0 if c == WEEKS_IDX else (0.5 if c == PRIOR_WEEKS_IDX else 0.0)
    return out


def _conformal_band(z, center, scales, target, limit, upper_pad=0.0, target_cov=0.80):
    """Boundary-aware split-conformal quantiles [q_lo, 0.0, q_hi] on normalized residuals z."""
    n = len(z)
    pad = 0.5 / (n + 1.0)
    lo_q = max(0.02, 0.10 - pad)
    hi_q = min(0.98, 0.90 + pad)
    q_lo = float(np.quantile(z, lo_q))
    q_hi = float(np.quantile(z, hi_q))
    lo_b = np.clip(center + scales * q_lo, 0.0, limit)
    hi_b = np.clip(center + scales * q_hi + upper_pad, 0.0, limit)
    below = float((target < lo_b).mean())
    above = float((target > hi_b).mean())
    if above < 0.03 and below < 0.19:
        lo_adj = min(0.32, max(0.02, (1.0 - target_cov) - above))
        q_lo = float(np.quantile(z, lo_adj))
    elif below < 0.03 and above < 0.19:
        hi_adj = max(0.68, min(0.98, target_cov + below))
        q_hi = float(np.quantile(z, hi_adj))
    return np.array([min(q_lo, 0.0), 0.0, max(q_hi, 0.0)], dtype=float)


def _epa_for(pos, stats):
    if pos == "QB":
        return stats.get("passing_epa"), stats.get("attempts", 0)
    if pos in ("RB", "FB"):
        return stats.get("rushing_epa"), stats.get("carries", 0)
    if pos in ("WR", "TE"):
        return stats.get("receiving_epa"), stats.get("targets", 0)
    return None, 0


def _snap_share(pos, stats):
    apps = stats.get("appearances")
    if apps is None:
        return 0.0, 0.0
    if pos in ("QB", "RB", "FB", "WR", "TE", "OT", "G", "C", "OL"):
        snaps, denom = stats.get("offense_snaps", 0), 65.0
    elif pos in ("K", "P", "LS", "KR", "PR", "ST"):
        snaps, denom = stats.get("st_snaps", 0), 25.0
    else:
        snaps, denom = stats.get("defense_snaps", 0), 65.0
    share = float(np.clip(snaps / max(max(apps, 1) * denom, 1.0), 0.0, 1.2))
    return share, 1.0


def features(row, prior_ema, prev_prod, peak_norm, experience, pick=None, prior_weeks=0.5,
             prior_had_weekly=False, cap_pct=None):
    pos = row["pos"]
    stat, scale = ROLES[pos]
    stats = row["stats"]
    age = float(row.get("age", 25))
    age_sq = ((age - 25.0) / 6.0) ** 2
    active_weeks = float(stats.get("active_weeks", -1))
    has_weekly = 1.0 if active_weeks >= 0 else 0.0
    value = stats.get(stat)
    measured = 1.0 if value is not None else 0.0
    prod_norm = float(np.clip((value or 0.0) / scale, 0.0, 3.0))
    prod_slope = float(np.clip(prod_norm - prev_prod, -2.0, 2.0)) if (measured and prev_prod is not None) else 0.0
    cur_peak = max(peak_norm, prod_norm) if measured else peak_norm
    peak_ratio = float(np.clip(prod_norm / max(cur_peak, 0.1), 0.0, 1.5)) if (measured and cur_peak > 0) else 0.0
    active = float(row["active"])

    is_drafted = 1.0 if (pick is not None and pick > 0) else 0.0
    draft_log = float(np.log1p(pick) / np.log1p(260.0)) if is_drafted else 1.0

    snap_share, has_snaps = _snap_share(pos, stats)

    opp_key = OPPORTUNITIES.get(stat)
    opp_val = float(stats.get(opp_key, 0.0)) if opp_key else 0.0
    if measured and opp_key and opp_val > 0 and value is not None:
        typ = TYPICAL_RATES.get(stat, 1.0)
        rate_per_opp = float(np.clip((value / opp_val) / typ, 0.0, 2.5))
    else:
        rate_per_opp = 0.0

    epa_val, epa_opps = _epa_for(pos, stats)
    if epa_val is not None and epa_opps >= 5:
        epa_per_opp = float(np.clip(epa_val / epa_opps, -1.5, 1.5))
        has_epa = 1.0
    else:
        epa_per_opp = 0.0
        has_epa = 0.0

    if pos in ("WR", "TE") and stats.get("target_share") is not None:
        opp_share = float(np.clip(stats["target_share"] * 3.0, 0.0, 1.5))
    elif opp_key and opp_val > 0:
        opp_share = float(np.clip(opp_val / OPP_SCALES.get(opp_key, 100.0), 0.0, 1.5))
    else:
        opp_share = 0.0

    cur_w = active_weeks / MAX_WEEKS if has_weekly else 0.5
    injury_bounce = float(max(0.0, prior_weeks - cur_w)) if (has_weekly and prior_had_weekly and cur_w < 0.75 * prior_weeks) else 0.0

    has_cap = 1.0 if cap_pct is not None else 0.0
    cap_norm = float(np.clip(cap_pct / 0.35, 0.0, 1.2)) if has_cap else 0.0

    return [
        age, age_sq, float(experience), active_weeks, has_weekly,
        prod_norm, float(prior_ema), prod_slope, float(cur_peak), peak_ratio,
        active, measured, draft_log, is_drafted, snap_share, has_snaps,
        rate_per_opp, epa_per_opp, has_epa, opp_share,
        float(prior_weeks), injury_bounce, cap_norm, has_cap,
        float(POSITIONS.index(pos)),
    ]


def prospect_vector(pos, age, games, volume):
    stat, scale = ROLES[pos]
    measured = 1.0 if stat != "roster" else 0.0
    prod_norm = float(np.clip(measured * volume / scale, 0.0, 3.0))
    age_f = float(age)
    age_sq = ((age_f - 25.0) / 6.0) ** 2
    active = 1.0 if games > 0 else 0.0
    peak_ratio = 1.0 if (measured and prod_norm > 0) else 0.0
    opp_share = float(np.clip(prod_norm * 0.75, 0.0, 1.5)) if measured else 0.0
    return np.asarray([
        age_f, age_sq, 0.0, float(games), 1.0,
        prod_norm, 0.0, 0.0, prod_norm, peak_ratio,
        active, measured, 1.0, 0.0, 0.0, 0.0,
        0.0, 0.0, 0.0, opp_share,
        0.5, 0.0, 0.0, 0.0,
        float(POSITIONS.index(pos)),
    ], dtype=float)


def dataset(roster, bios=None, cap_lookup=None):
    bios = bios or {}
    cap_lookup = cap_lookup or {}
    keys, seasons, vectors, labels = [], [], [], []
    for key, history in roster.items():
        pick = bios.get(key, {}).get("pick")
        prior_ema = 0.0
        prev_prod = None
        peak_norm = 0.0
        prior_weeks = 0.5
        prior_had_weekly = False
        first_year = history[0]["year"]
        for row in history:
            # OverTheCap historical_contracts has >=96% league coverage from 2017+ (pre-2017 has survivorship bias)
            cap_pct = cap_lookup.get((key, row["year"])) if row["year"] >= 2017 else None
            vector = features(
                row, prior_ema, prev_prod, peak_norm, row["year"] - first_year,
                pick=pick, prior_weeks=prior_weeks, prior_had_weekly=prior_had_weekly, cap_pct=cap_pct,
            )
            if vector[MEASURED_IDX]:
                prior_ema = 0.5 * (prior_ema + vector[PROD_IDX])
                prev_prod = vector[PROD_IDX]
                peak_norm = max(peak_norm, vector[PROD_IDX])
            if vector[HAS_WEEKLY_IDX]:
                prior_weeks = vector[WEEKS_IDX] / MAX_WEEKS
                prior_had_weekly = True
            keys.append(key)
            seasons.append(row["year"])
            vectors.append(vector)
            labels.append([
                row["active"],
                vector[PROD_IDX] if vector[MEASURED_IDX] else np.nan,
                vector[WEEKS_IDX] / MAX_WEEKS if vector[WEEKS_IDX] >= 0 else np.nan,
            ])
    return np.asarray(keys), np.asarray(seasons), np.asarray(vectors, dtype=float), np.asarray(labels)


def basis(inputs):
    age = (inputs[:, AGE_IDX] - 25.0) / 6.0
    age_sq = inputs[:, AGE_SQ_IDX]
    exp = inputs[:, EXP_IDX] / 8.0
    weeks = np.where(inputs[:, WEEKS_IDX] < 0, 0.5, inputs[:, WEEKS_IDX] / MAX_WEEKS)
    rest = inputs[:, HAS_WEEKLY_IDX:POS_IDX]
    roles = np.eye(len(POSITIONS))[inputs[:, POS_IDX].astype(int)]
    return np.column_stack((age, age_sq, exp, weeks, rest, roles))


def _project_simplex(v):
    u = np.sort(v)[::-1]
    cssv = np.cumsum(u) - 1.0
    ind = np.arange(1, len(v) + 1)
    cond = u - cssv / ind > 0
    rho = ind[cond][-1]
    theta = cssv[cond][-1] / float(rho)
    return np.maximum(v - theta, 0.0)


def _fit_simplex(preds, target, binary=False, prior=None, reg=0.0):
    n, m = preds.shape
    w = np.full(m, 1.0 / m) if prior is None else prior.copy()
    if n == 0:
        return w
    prior_w = np.full(m, 1.0 / m) if prior is None else prior
    eps = 0.015
    lr = 0.5
    for step in range(220):
        pred = preds @ w
        if binary:
            p = np.clip(pred, 1e-4, 1.0 - 1e-4)
            d_brier = 2.0 * (p - target) / n
            d_log = 0.25 * (p - target) / (p * (1.0 - p) * n)
            grad = preds.T @ (d_brier + np.clip(d_log, -5.0, 5.0))
        else:
            diff = pred - target
            d_huber = diff / np.sqrt(diff * diff + eps * eps)
            d_l2 = 0.5 * diff
            grad = (preds.T @ (d_huber + d_l2)) / n
        if reg > 0:
            grad = grad + 2.0 * reg * (w - prior_w)
        step_size = lr / (1.0 + 0.03 * step)
        w_new = _project_simplex(w - step_size * grad)
        if np.max(np.abs(w_new - w)) < 1e-6:
            w = w_new
            break
        w = w_new
    return w / w.sum()


class Blend:
    def __init__(self, inputs, target, label, sample_weight=None):
        self.label = label
        self.binary = label == "roster"
        self.limit = 3.0 if label == "production" else 1.0
        self.drop_cols = []
        for flag_idx, cols in ERA_GATES:
            if inputs[:, flag_idx].mean() < 0.25:
                self.drop_cols.extend(cols)
        clean_in = _apply_mask(inputs, self.drop_cols)
        base = basis(clean_in)
        sw = sample_weight
        if self.binary:
            self.linear = _logreg(0.4, max_iter=300).fit(base, target.astype(int), sample_weight=sw)
            self.boost = HistGradientBoostingClassifier(
                max_iter=75, max_leaf_nodes=15, min_samples_leaf=35, l2_regularization=3.0,
                learning_rate=0.07, categorical_features=[POS_IDX], random_state=13, early_stopping=False,
            ).fit(clean_in, target.astype(int), sample_weight=sw)
            self.trend = HistGradientBoostingClassifier(
                max_iter=90, max_leaf_nodes=21, min_samples_leaf=25, l2_regularization=6.0,
                learning_rate=0.055, max_depth=5, categorical_features=[POS_IDX], random_state=29, early_stopping=False,
            ).fit(clean_in, target.astype(int), sample_weight=sw)
        else:
            self.linear = Ridge(alpha=18.0).fit(base, target, sample_weight=sw)
            self.boost = HistGradientBoostingRegressor(
                loss="squared_error", max_iter=80, max_leaf_nodes=15, min_samples_leaf=35,
                l2_regularization=3.0, learning_rate=0.07, categorical_features=[POS_IDX],
                random_state=13, early_stopping=False,
            ).fit(clean_in, target, sample_weight=sw)
            self.trend = HistGradientBoostingRegressor(
                loss="absolute_error", max_iter=85, max_leaf_nodes=15, min_samples_leaf=35,
                l2_regularization=3.0, learning_rate=0.07, categorical_features=[POS_IDX],
                random_state=29, early_stopping=False,
            ).fit(clean_in, target, sample_weight=sw)

        self.means = np.empty((len(POSITIONS), 24))
        self.peers = {}
        self.sizes = {}
        ages = self.ages(clean_in)
        for index in range(len(POSITIONS)):
            group = clean_in[:, POS_IDX] == index
            self.sizes[index] = int(group.sum())
            if group.any():
                observations = target[group]
                self.peers[index] = (KDTree(base[group][:, PEER_COLS]), observations)
                count = np.bincount(ages[group], minlength=24)
                total = np.bincount(ages[group], observations, minlength=24)
                self.means[index] = (total + 12.0 * observations.mean()) / (count + 12.0)
            else:
                self.means[index] = target.mean()

        self.weights = np.zeros((len(POSITIONS), len(METHODS)))
        self.z_bands = np.zeros((len(POSITIONS), 3))
        self.scale_coef = np.array([0.1, 0.0, 0.0])
        self.scale_floor = 0.04 if label == "workload" else 0.05
        self.upper_pad = 0.0
        self.platt = None
        self.cal_count = np.zeros(len(POSITIONS), dtype=int)

    @staticmethod
    def ages(inputs):
        return (inputs[:, AGE_IDX].astype(int) - 19).clip(0, 23)

    def _scale_features(self, center, raw):
        spread = raw[:, :5].std(axis=1)
        if self.label == "workload":
            return np.column_stack((np.ones_like(center), spread))
        return np.column_stack((np.ones_like(center), np.clip(center, 0.0, self.limit), spread))

    def _scale(self, center, raw):
        feats = self._scale_features(center, raw)
        return np.maximum(self.scale_floor, feats @ self.scale_coef)

    def predict(self, inputs):
        clean_in = _apply_mask(inputs, self.drop_cols)
        base = basis(clean_in)
        roles = clean_in[:, POS_IDX].astype(int)
        curve = self.means[roles, self.ages(clean_in)]
        neighbors = curve.copy()
        for index in np.unique(roles):
            if index in self.peers:
                tree, values = self.peers[index]
                group = roles == index
                k = min(32, len(values))
                dists, hits = tree.query(base[group][:, PEER_COLS], k=k, return_distance=True)
                w = 1.0 / (dists + 0.15)
                neighbors[group] = (values[hits] * w).sum(axis=1) / w.sum(axis=1)
        if self.binary:
            lin = self.linear.predict_proba(base)[:, 1]
            bst = self.boost.predict_proba(clean_in)[:, 1]
            trd = self.trend.predict_proba(clean_in)[:, 1]
            last = inputs[:, ACTIVE_IDX]
        else:
            lin = self.linear.predict(base)
            bst = self.boost.predict(clean_in)
            trd = self.trend.predict(clean_in)
            if self.label == "workload":
                last = np.where(inputs[:, WEEKS_IDX] >= 0, inputs[:, WEEKS_IDX] / MAX_WEEKS, curve)
            else:
                last = np.where(inputs[:, MEASURED_IDX] > 0, inputs[:, PROD_IDX], curve)
        raw = np.column_stack((lin, bst, neighbors, curve, trd, last))
        return raw.clip(0.0, self.limit)

    def calibrate(self, inputs, target, cal_max_year=2025):
        predictions = self.predict(inputs)
        roles = inputs[:, POS_IDX].astype(int)
        w_pool = _fit_simplex(predictions, target, binary=self.binary, reg=0.002)
        for index in range(len(POSITIONS)):
            group = roles == index
            n_pos = int(group.sum())
            self.cal_count[index] = n_pos
            if n_pos >= 15:
                reg = 25.0 / (n_pos + 25.0) * 0.25
                w_pos = _fit_simplex(predictions[group], target[group], binary=self.binary, prior=w_pool, reg=reg)
                shrink = n_pos / (n_pos + 20.0)
                w = shrink * w_pos + (1.0 - shrink) * w_pool
                self.weights[index] = w / w.sum()
            else:
                self.weights[index] = w_pool

        center = (predictions * self.weights[roles]).sum(axis=1)
        if self.binary:
            p_clip = np.clip(center, 1e-4, 1.0 - 1e-4)
            logits = np.log(p_clip / (1.0 - p_clip))[:, None]
            if len(target) >= 60 and len(np.unique(target.astype(int))) == 2:
                cal = _logreg(2.0).fit(logits, target.astype(int))
                cal_probs = cal.predict_proba(logits)[:, 1]
                if ((cal_probs - target) ** 2).mean() <= ((center - target) ** 2).mean() + 1e-5:
                    self.platt = cal
            return self

        if self.label == "workload" and cal_max_year < 2021:
            self.upper_pad = 1.0 / MAX_WEEKS

        residual = target - center
        abs_res = np.abs(residual)
        s_feats = self._scale_features(center, predictions)
        coef = Ridge(alpha=20.0, fit_intercept=False).fit(s_feats, abs_res).coef_
        coef = np.maximum(coef, 0.0)
        coef[0] = max(coef[0], self.scale_floor)
        self.scale_coef = coef

        scales = self._scale(center, predictions)
        z = residual / scales
        q_pool = _conformal_band(z, center, scales, target, self.limit, upper_pad=self.upper_pad)
        for index, size in enumerate(self.cal_count):
            if size >= 25:
                g = roles == index
                q_pos = _conformal_band(z[g], center[g], scales[g], target[g], self.limit, upper_pad=self.upper_pad)
                gamma = size / (size + 40.0)
                self.z_bands[index] = gamma * q_pos + (1.0 - gamma) * q_pool
            else:
                self.z_bands[index] = q_pool
        return self

    def outcomes(self, inputs):
        roles = inputs[:, POS_IDX].astype(int)
        raw = self.predict(inputs)
        center = (raw * self.weights[roles]).sum(axis=1)
        if self.binary:
            if self.platt is not None:
                p_clip = np.clip(center, 1e-4, 1.0 - 1e-4)
                logits = np.log(p_clip / (1.0 - p_clip))[:, None]
                center = self.platt.predict_proba(logits)[:, 1]
            return center.clip(0.0, 1.0), raw
        scales = self._scale(center, raw)
        bounds = center[:, None] + scales[:, None] * self.z_bands[roles]
        if self.upper_pad > 0:
            bounds[:, 2] += self.upper_pad
        bounds = bounds.clip(0.0, self.limit)
        bounds[:, 0] = np.minimum(bounds[:, 0], bounds[:, 1])
        bounds[:, 2] = np.maximum(bounds[:, 2], bounds[:, 1])
        return bounds, raw


def metrics(model, inputs, truth):
    summary = {}
    prediction, parts = model.outcomes(inputs)
    for index in np.unique(inputs[:, POS_IDX].astype(int)):
        group = inputs[:, POS_IDX] == index
        actual = truth[group]
        est = prediction[group]
        point = est if model.binary else est[:, 1]
        scale = 1 if model.binary else MAX_WEEKS if model.label == "workload" else ROLES[POSITIONS[index]][1]
        loss = (point - actual) * scale
        baseline = (parts[group, -1] - actual) * scale
        report = dict(n=len(actual), mae=round(float(abs(loss).mean()), 3),
                      rmse=round(float(np.sqrt((loss ** 2).mean())), 3),
                      baseline=round(float(abs(baseline).mean()), 3),
                      methods=np.round(abs(parts[group] - actual[:, None]).mean(axis=0) * scale, 3).tolist())
        if model.binary:
            report.update(brier=round(float((loss ** 2).mean()), 4), predicted=round(float(point.mean()), 3),
                          actual=round(float(actual.mean()), 3))
        else:
            report["coverage"] = round(float(((est[:, 0] <= actual) & (actual <= est[:, 2])).mean()), 3)
        summary[POSITIONS[index]] = report
    return summary


def fit(inputs, labels, years, cutoff, label):
    valid = np.isfinite(labels)
    cal_span = 2
    calibration = (years > cutoff - cal_span) & (years <= cutoff) & valid
    if calibration.sum() < 260 and ((years <= cutoff - 3) & valid).sum() >= 200:
        cal_span = 3
        calibration = (years > cutoff - cal_span) & (years <= cutoff) & valid
    train_mask = (years <= cutoff - cal_span) & valid
    assert train_mask.any() and calibration.any() and years[train_mask].max() < years[calibration].min()
    if label == "production":
        sw = None
    else:
        sw = np.maximum(0.4, 0.95 ** np.maximum(0, (cutoff - cal_span) - years[train_mask]))
    return Blend(inputs[train_mask], labels[train_mask], label, sample_weight=sw).calibrate(
        inputs[calibration], labels[calibration], cal_max_year=int(cutoff),
    )


def reliability_deciles(preds, actuals):
    preds = np.asarray(preds, dtype=float)
    actuals = np.asarray(actuals, dtype=float)
    deciles = []
    for i in range(10):
        lo = i * 0.1
        hi = (i + 1) * 0.1
        mask = (preds >= lo) & (preds <= hi if i == 9 else preds < hi)
        n = int(mask.sum())
        if n > 0:
            deciles.append(dict(
                pred=round(float(preds[mask].mean()), 4),
                actual=round(float(actuals[mask].mean()), 4),
                n=n,
            ))
    return dict(deciles=deciles)


def train(dataset_rows, end):
    keys, years, inputs, labels = dataset_rows
    numbered = {(key, year): index for index, (key, year) in enumerate(zip(keys, years))}
    models, reports, replays = {}, {}, {}
    cal_preds, cal_actuals = [], []
    for horizon in range(1, 11):
        outcomes = years + horizon
        indices = [numbered.get((key, year), -1) for key, year in zip(keys, outcomes)]
        target = np.vstack((labels, [0, np.nan, np.nan]))[indices]
        origin = end - horizon
        test = years == origin
        assert all(outcomes[test] == end)
        report, replay = {}, {}
        for column, label in enumerate(("roster", "production", "workload")):
            truth = target[:, column]
            if label == "production":
                changed = inputs[indices, POS_IDX] != inputs[:, POS_IDX]
                truth[changed | (target[:, 0] == 0)] = np.nan
            if label == "workload":
                truth[target[:, 0] == 0] = np.nan
            historical = fit(inputs, truth, outcomes, origin, label)
            mask = test & np.isfinite(truth)
            report[label] = metrics(historical, inputs[mask], truth[mask])
            if label == "roster":
                hp, _ = historical.outcomes(inputs[mask])
                cal_preds.append(hp)
                cal_actuals.append(truth[mask])
            if horizon in YEARS:
                values, _ = historical.outcomes(inputs[test])
                for key, vector, guess, actual in zip(keys[test], inputs[test], values, truth[test]):
                    pos = POSITIONS[int(vector[POS_IDX])]
                    if not column:
                        replay[key] = [pos, round(float(guess), 3), int(actual)]
                    else:
                        scale = MAX_WEEKS if label == "workload" else ROLES[pos][1]
                        supported = label == "workload" or (historical.sizes[int(vector[POS_IDX])] >= 35 and ROLES[pos][0] != "roster")
                        replay[key].extend([round(float(guess[1]) * scale, 1) if supported else None,
                                            round(float(actual) * scale, 1) if np.isfinite(actual) else None])
            live = fit(inputs, truth, outcomes, end, label)
            models[horizon, label] = live
            for pos, scores in report[label].items():
                index = POSITIONS.index(pos)
                scores["weights"] = live.weights[index].round(4).tolist()
                scores["calibration"] = int(live.cal_count[index])
                scores["training"] = live.sizes[index]
        reports[horizon] = report
        if replay:
            replays[horizon] = replay
        print(f"Year +{horizon}: {int(test.sum())} roster rows held out from {origin} to {end}", flush=True)
    calibration = reliability_deciles(np.concatenate(cal_preds), np.concatenate(cal_actuals))
    return models, reports, replays, calibration


def train_tier_odds(dataset_rows, roster, training_end):
    """Predict 5-year peak career tier probabilities: [Superstar, Star, ProBowl, Starter, Reserve, Out]."""
    keys, years, inputs, _ = dataset_rows
    tier_by_key_year = {}
    for key, history in roster.items():
        for rec in history:
            tier_by_key_year[(key, rec["year"])] = (rec["active"], rec["tier"]["level"])

    valid_idx = []
    targets = []
    for i, (key, year) in enumerate(zip(keys, years)):
        if year + 5 > training_end:
            continue
        any_active = False
        best_level = 0
        for h in range(1, 6):
            obs = tier_by_key_year.get((key, int(year) + h))
            if obs and obs[0]:
                any_active = True
                if obs[1] > best_level:
                    best_level = obs[1]
        if not any_active:
            cls = 5  # Out
        elif best_level == 5:
            cls = 0  # Superstar
        elif best_level == 4:
            cls = 1  # Star
        elif best_level == 3:
            cls = 2  # ProBowl
        elif best_level == 2:
            cls = 3  # Starter
        else:
            cls = 4  # Reserve
        valid_idx.append(i)
        targets.append(cls)

    valid_idx = np.asarray(valid_idx, dtype=int)
    targets = np.asarray(targets, dtype=int)
    clf = HistGradientBoostingClassifier(
        max_iter=70, max_leaf_nodes=15, min_samples_leaf=40, l2_regularization=4.0,
        learning_rate=0.08, categorical_features=[POS_IDX], random_state=13, early_stopping=False,
    ).fit(inputs[valid_idx], targets)
    return clf


def predict_tier_odds(clf, inputs):
    raw = clf.predict_proba(inputs)
    probs = np.zeros((len(inputs), 6), dtype=float)
    for col, cls in enumerate(clf.classes_):
        probs[:, int(cls)] = raw[:, col]
    rounded = np.round(probs, 3)
    # Adjust largest entry so each row sums cleanly to 1.0
    diff = np.round(1.0 - rounded.sum(axis=1), 3)
    top_col = rounded.argmax(axis=1)
    rounded[np.arange(len(rounded)), top_col] = np.round(rounded[np.arange(len(rounded)), top_col] + diff, 3)
    return rounded.tolist()


def compute_drivers(models, current):
    """5-group ablation forecast drivers on +3Y median (production if supported, else active_weeks)."""
    roles = current[:, POS_IDX].astype(int)
    pos_med = np.zeros((len(POSITIONS), N_FEATURES), dtype=float)
    global_med = np.median(current, axis=0)
    for p in range(len(POSITIONS)):
        mask = (roles == p) & (current[:, ACTIVE_IDX] > 0)
        if mask.sum() >= 10:
            pos_med[p] = np.median(current[mask], axis=0)
        else:
            pos_med[p] = global_med
        pos_med[p, POS_IDX] = float(p)

    prod_model = models[3, "production"]
    week_model = models[3, "workload"]
    use_prod = np.asarray([ROLES[POSITIONS[p]][0] != "roster" and prod_model.sizes[p] >= 35 for p in roles], dtype=bool)
    scales = np.asarray([ROLES[POSITIONS[p]][1] if use_prod[i] else MAX_WEEKS for i, p in enumerate(roles)], dtype=float)

    base_prod = prod_model.outcomes(current)[0][:, 1]
    base_week = week_model.outcomes(current)[0][:, 1]
    base_med = np.where(use_prod, base_prod, base_week)

    deltas = {}
    for key, en, zh, cols in DRIVER_GROUPS:
        ablated = current.copy()
        for c in cols:
            ablated[:, c] = pos_med[roles, c]
        ab_prod = prod_model.outcomes(ablated)[0][:, 1]
        ab_week = week_model.outcomes(ablated)[0][:, 1]
        ab_med = np.where(use_prod, ab_prod, ab_week)
        deltas[key] = np.round((base_med - ab_med) * scales, 1)

    result = []
    for i in range(len(current)):
        items = [dict(key=key, en=en, zh=zh, delta=float(deltas[key][i])) for key, en, zh, _ in DRIVER_GROUPS]
        items.sort(key=lambda item: abs(item["delta"]), reverse=True)
        result.append(items)
    return result


def multi_cohort_replays(dataset_rows, bios, roster, training_end, cohorts=(2015, 2017, 2019, 2021)):
    """Strict out-of-time multi-cohort visual career replays for qualifying young players (age <= 25)."""
    from hashlib import sha256
    keys, years, inputs, labels = dataset_rows
    numbered = {(key, int(year)): index for index, (key, year) in enumerate(zip(keys, years))}
    key_year_rec = {(key, rec["year"]): rec for key, hist in roster.items() for rec in hist}

    cases = []
    summary = {}
    for origin in cohorts:
        max_h = min(10, training_end - origin)
        if max_h < 1:
            continue
        cohort_mask = (years == origin) & (inputs[:, AGE_IDX] <= 25) & (
            (inputs[:, PROD_IDX] > 0) | (inputs[:, WEEKS_IDX] > 0)
        )
        cohort_indices = np.where(cohort_mask)[0]
        if not len(cohort_indices):
            continue
        cohort_inputs = inputs[cohort_indices]
        cohort_keys = keys[cohort_indices]

        # Fit strict out-of-time models for each horizon h=1..max_h with cutoff=origin
        h_preds = {}
        for h in range(1, max_h + 1):
            outcomes = years + h
            indices = [numbered.get((k, int(y)), -1) for k, y in zip(keys, outcomes)]
            target = np.vstack((labels, [0, np.nan, np.nan]))[indices]

            r_truth = target[:, 0].copy()
            p_truth = target[:, 1].copy()
            w_truth = target[:, 2].copy()
            changed = inputs[indices, POS_IDX] != inputs[:, POS_IDX]
            p_truth[changed | (target[:, 0] == 0)] = np.nan
            w_truth[target[:, 0] == 0] = np.nan

            m_r = fit(inputs, r_truth, outcomes, origin, "roster")
            m_p = fit(inputs, p_truth, outcomes, origin, "production")
            m_w = fit(inputs, w_truth, outcomes, origin, "workload")

            r_out, _ = m_r.outcomes(cohort_inputs)
            p_out, p_parts = m_p.outcomes(cohort_inputs)
            w_out, w_parts = m_w.outcomes(cohort_inputs)
            h_preds[h] = (r_out, p_out, p_parts[:, -1], w_out, w_parts[:, -1], m_p.sizes)

        # Evaluate cohort summary across ALL qualifying young players
        err_list, base_list, cov_list, brier_list = [], [], [], []
        player_entries = []
        for idx_local, (k, vec) in enumerate(zip(cohort_keys.tolist(), cohort_inputs)):
            pos_i = int(vec[POS_IDX])
            pos = POSITIONS[pos_i]
            stat, scale = ROLES[pos]
            rec0 = key_year_rec.get((k, origin), {})
            use_prod = stat != "roster" and h_preds[1][5][pos_i] >= 35 and vec[MEASURED_IDX] > 0
            metric_name = stat if use_prod else "active_weeks"
            metric_scale = scale if use_prod else MAX_WEEKS
            baseline_val = round(float((vec[PROD_IDX] if use_prod else max(vec[WEEKS_IDX], 0.0) / MAX_WEEKS) * metric_scale), 1)

            future = []
            for h in range(1, max_h + 1):
                r_out, p_out, p_last, w_out, w_last, _ = h_preds[h]
                f_yr = origin + h
                f_rec = key_year_rec.get((k, f_yr))
                f_active = int(f_rec["active"]) if f_rec else 0
                r_prob = round(float(r_out[idx_local]), 3)
                brier_list.append((r_prob - f_active) ** 2)

                if use_prod:
                    pred_band = [round(float(v * metric_scale), 1) for v in p_out[idx_local]]
                    last_val = round(float(p_last[idx_local] * metric_scale), 1)
                    if f_rec and f_active and f_rec["pos"] == pos and stat in f_rec["stats"]:
                        act_val = round(float(f_rec["stats"][stat]), 1)
                    else:
                        act_val = None
                else:
                    pred_band = [round(float(v * metric_scale), 1) for v in w_out[idx_local]]
                    last_val = round(float(w_last[idx_local] * metric_scale), 1)
                    if f_rec and f_active and "active_weeks" in f_rec["stats"]:
                        act_val = round(float(f_rec["stats"]["active_weeks"]), 1)
                    else:
                        act_val = None

                if act_val is not None:
                    # Normalized MAE / baseline / coverage so summary aggregates cleanly across positions
                    err_list.append(abs(pred_band[1] - act_val) / metric_scale)
                    base_list.append(abs(last_val - act_val) / metric_scale)
                    cov_list.append(1.0 if pred_band[0] <= act_val <= pred_band[2] else 0.0)

                future.append(dict(
                    year=f_yr, actual=act_val, active=f_active,
                    pred=pred_band, roster=r_prob, last=last_val,
                ))

            # Notable score for selecting diverse featured visual replays
            peak_future = max((f["actual"] or 0.0) / metric_scale for f in future)
            notable_score = (vec[PROD_IDX] * 2.0 + max(vec[WEEKS_IDX], 0) / MAX_WEEKS + peak_future * 1.5
                             + (1.5 if vec[IS_DRAFTED_IDX] and vec[DRAFT_LOG_IDX] < 0.6 else 0.0))
            player_entries.append((notable_score, pos, dict(
                origin=origin, id=k, name=bios[k]["name"], pos=pos,
                team=rec0.get("team", ""), age=int(round(vec[AGE_IDX])),
                metric=metric_name, unit=sha256(k.encode()).hexdigest()[:2],
                baseline=baseline_val, future=future,
            )))

        summary[str(origin)] = dict(
            n=len(cohort_indices),
            mae=round(float(np.mean(err_list)), 4) if err_list else 0.0,
            baseline=round(float(np.mean(base_list)), 4) if base_list else 0.0,
            coverage=round(float(np.mean(cov_list)), 3) if cov_list else 0.0,
            brier=round(float(np.mean(brier_list)), 4) if brier_list else 0.0,
        )

        # Select up to 75 diverse notable cases per cohort (stratified top per position + top overall)
        by_pos = {}
        for score, pos, entry in sorted(player_entries, key=lambda x: x[0], reverse=True):
            by_pos.setdefault(pos, []).append((score, entry))
        picked_ids = set()
        cohort_cases = []
        for pos, items in by_pos.items():
            cap = 10 if pos in ("QB", "RB", "WR", "TE") else 4
            for _, entry in items[:cap]:
                if entry["id"] not in picked_ids:
                    picked_ids.add(entry["id"])
                    cohort_cases.append(entry)
        for score, _, entry in sorted(player_entries, key=lambda x: x[0], reverse=True):
            if len(cohort_cases) >= 75:
                break
            if entry["id"] not in picked_ids:
                picked_ids.add(entry["id"])
                cohort_cases.append(entry)
        cases.extend(cohort_cases)
        print(f"Cohort {origin} replay: {len(cohort_indices)} young players, {len(cohort_cases)} featured, "
              f"norm MAE {summary[str(origin)]['mae']:.3f} vs {summary[str(origin)]['baseline']:.3f}, "
              f"cov {summary[str(origin)]['coverage']:.3f}, brier {summary[str(origin)]['brier']:.4f}", flush=True)

    return dict(cohorts=[int(c) for c in cohorts if str(c) in summary], cases=cases, summary=summary)


def forecast(models, inputs, detailed=True):
    result = [[] for _ in inputs]
    for horizon in range(1, 11):
        activity, _ = models[horizon, "roster"].outcomes(inputs)
        weeks, week_parts = models[horizon, "workload"].outcomes(inputs)
        production = models[horizon, "production"]
        bands, parts = production.outcomes(inputs)
        for index, vector in enumerate(inputs):
            pos = int(vector[POS_IDX])
            stat, scale = ROLES[POSITIONS[pos]]
            record = [round(float(activity[index]), 3), *(weeks[index] * MAX_WEEKS).round(1).tolist()]
            if stat != "roster" and production.sizes[pos] >= 35:
                record += (bands[index] * scale).round(1).tolist()
            else:
                record += [None, None, None]
            if detailed and horizon in YEARS:
                record += (week_parts[index] * MAX_WEEKS).round(1).tolist()
                if record[5] is not None:
                    record += (parts[index] * scale).round(1).tolist()
            result[index].append(record)
    return result


def scenario(vector, opportunity=1, efficiency=1, availability=1, active_weeks=None):
    adjusted = vector.copy()
    if active_weeks is not None:
        adjusted[WEEKS_IDX] = float(active_weeks)
        adjusted[HAS_WEEKLY_IDX] = 1.0
        adjusted[ACTIVE_IDX] = float(active_weeks > 0)
        cur_w = float(active_weeks) / MAX_WEEKS
        adjusted[BOUNCE_IDX] = float(max(0.0, adjusted[PRIOR_WEEKS_IDX] - cur_w)) if cur_w < 0.75 * adjusted[PRIOR_WEEKS_IDX] else 0.0
    elif vector[WEEKS_IDX] >= 0 or availability == 0:
        adjusted[WEEKS_IDX] = float(min(MAX_WEEKS, max(0.0, vector[WEEKS_IDX] * availability)))
        cur_w = adjusted[WEEKS_IDX] / MAX_WEEKS
        if vector[HAS_WEEKLY_IDX]:
            adjusted[BOUNCE_IDX] = float(max(0.0, adjusted[PRIOR_WEEKS_IDX] - cur_w)) if cur_w < 0.75 * adjusted[PRIOR_WEEKS_IDX] else 0.0

    new_prod = float(np.clip(vector[PROD_IDX] * opportunity * efficiency * availability, 0.0, 3.0))
    adjusted[SLOPE_IDX] = float(np.clip(vector[SLOPE_IDX] + (new_prod - vector[PROD_IDX]), -2.0, 2.0))
    adjusted[PROD_IDX] = new_prod
    adjusted[PRIOR_EMA_IDX] = float(np.clip(vector[PRIOR_EMA_IDX] * efficiency, 0.0, 3.0))
    adjusted[PEAK_IDX] = float(max(vector[PEAK_IDX], new_prod))
    adjusted[PEAK_RATIO_IDX] = float(np.clip(new_prod / max(adjusted[PEAK_IDX], 0.1), 0.0, 1.5)) if (adjusted[MEASURED_IDX] and adjusted[PEAK_IDX] > 0) else 0.0
    adjusted[SNAP_IDX] = float(np.clip(vector[SNAP_IDX] * opportunity * availability, 0.0, 1.2))
    adjusted[RATE_IDX] = float(np.clip(vector[RATE_IDX] * efficiency, 0.0, 2.5))
    if vector[HAS_EPA_IDX]:
        adjusted[EPA_IDX] = float(np.clip(vector[EPA_IDX] + (efficiency - 1.0) * 0.35, -1.5, 1.5))
    adjusted[OPP_SHARE_IDX] = float(np.clip(vector[OPP_SHARE_IDX] * opportunity, 0.0, 1.5))

    if availability == 0 or active_weeks == 0:
        adjusted[ACTIVE_IDX] = 0.0
        adjusted[PROD_IDX] = 0.0
        adjusted[PEAK_RATIO_IDX] = 0.0
        adjusted[SNAP_IDX] = 0.0
        adjusted[OPP_SHARE_IDX] = 0.0
    return adjusted
