import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.neighbors import KDTree
from catalog import ROLES

POSITIONS = list(ROLES)
YEARS = (1, 3, 5, 10)
METHODS = ["Ridge", "Boost", "Peers", "Age", "Trend", "Last"]
MAX_WEEKS = 18


def features(row, prior, experience):
    stat, scale = ROLES[row["pos"]]
    value = row["stats"].get(stat)
    return [row.get("age", 25), experience, row["stats"].get("active_weeks", -1), (value or 0) / scale,
            prior, row["active"], int(value is not None), POSITIONS.index(row["pos"])]


def dataset(roster):
    keys, seasons, vectors, labels = [], [], [], []
    for key, history in roster.items():
        prior = 0
        for row in history:
            vector = features(row, prior, row["year"] - history[0]["year"])
            if vector[6]:
                prior = .5 * (prior + vector[3])
            keys.append(key)
            seasons.append(row["year"])
            vectors.append(vector)
            labels.append([row["active"], vector[3] if vector[6] else np.nan,
                           vector[2] / MAX_WEEKS if vector[2] >= 0 else np.nan])
    return np.asarray(keys), np.asarray(seasons), np.asarray(vectors, dtype=float), np.asarray(labels)


def basis(inputs):
    age, exp, games, prod, prior, active, measured, role = inputs.T
    return np.column_stack(((age - 25) / 6, exp / 8, np.where(games < 0, .5, games / MAX_WEEKS), prod, prior,
                            active, measured, games >= 0, np.eye(len(POSITIONS))[role.astype(int)]))


class Blend:
    def __init__(self, inputs, target, label):
        self.label = label
        self.binary = label == "roster"
        self.limit = 3 if label == "production" else 1
        base = basis(inputs)
        self.ridge = Ridge(alpha=12).fit(base, target)
        options = dict(max_iter=30, max_leaf_nodes=10, min_samples_leaf=45, l2_regularization=2,
                       learning_rate=.11, random_state=13, early_stopping=False)
        self.boost = HistGradientBoostingRegressor(**options).fit(base[:, [0, 1, 2, 3, 5, 6, *range(7, base.shape[1])]], target)
        self.trend = HistGradientBoostingRegressor(**options).fit(base, target)
        self.means = np.empty((len(POSITIONS), 24))
        self.peers = {}
        self.sizes = {}
        ages = self.ages(inputs)
        for index in range(len(POSITIONS)):
            group = inputs[:, -1] == index
            self.sizes[index] = int(group.sum())
            if group.any():
                observations = target[group]
                self.peers[index] = (KDTree(base[group, :6]), observations)
                count = np.bincount(ages[group], minlength=24)
                total = np.bincount(ages[group], observations, minlength=24)
                self.means[index] = (total + 12 * observations.mean()) / (count + 12)
            else:
                self.means[index] = target.mean()
        self.weights = np.zeros((len(POSITIONS), len(METHODS)))
        self.bands = np.zeros((len(POSITIONS), 3))
        self.cal_count = np.zeros(len(POSITIONS), dtype=int)

    @staticmethod
    def ages(inputs):
        return (inputs[:, 0].astype(int) - 19).clip(0, 23)

    def predict(self, inputs):
        base = basis(inputs)
        roles = inputs[:, -1].astype(int)
        curve = self.means[roles, self.ages(inputs)]
        neighbors = curve.copy()
        for index in np.unique(roles):
            if index in self.peers:
                tree, values = self.peers[index]
                group = roles == index
                hits = tree.query(base[group, :6], k=min(24, len(values)), return_distance=False)
                neighbors[group] = values[hits].mean(axis=1)
        if self.label == "workload":
            last = np.where(inputs[:, 2] >= 0, inputs[:, 2] / MAX_WEEKS, curve)
        elif self.label == "production":
            last = np.where(inputs[:, 6], inputs[:, 3], curve)
        else:
            last = inputs[:, 5]
        raw = np.column_stack((self.ridge.predict(base),
                               self.boost.predict(base[:, [0, 1, 2, 3, 5, 6, *range(7, base.shape[1])]]),
                               neighbors, curve, self.trend.predict(base), last))
        return raw.clip(0, self.limit)

    def calibrate(self, inputs, target):
        predictions = self.predict(inputs)
        errors = (predictions - target[:, None]) ** 2
        pooled = errors.mean(axis=0)
        roles = inputs[:, -1].astype(int)
        for index in range(len(POSITIONS)):
            group = roles == index
            self.cal_count[index] = group.sum()
            losses = (errors[group].sum(axis=0) + 25 * pooled) / (group.sum() + 25)
            weights = 1 / np.maximum(losses, .0001)
            if group.sum() >= 35 and losses.min() < .75 * (weights @ losses) / weights.sum():
                weights = (losses == losses.min()).astype(float)
            self.weights[index] = weights / weights.sum()
        residual = target - (predictions * self.weights[roles]).sum(axis=1)
        for index, size in enumerate(self.cal_count):
            self.bands[index] = np.quantile(residual[roles == index] if size >= 35 else residual, [.1, .5, .9])
        return self

    def outcomes(self, inputs):
        roles = inputs[:, -1].astype(int)
        raw = self.predict(inputs)
        center = (raw * self.weights[roles]).sum(axis=1)
        bounds = center[:, None] + self.bands[roles]
        return (center if self.binary else bounds.clip(0, self.limit)), raw


def metrics(model, inputs, truth):
    summary = {}
    prediction, parts = model.outcomes(inputs)
    for index in np.unique(inputs[:, -1].astype(int)):
        group = inputs[:, -1] == index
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
    train = (years <= cutoff - 2) & valid
    calibration = (years > cutoff - 2) & (years <= cutoff) & valid
    assert train.any() and calibration.any() and years[train].max() < years[calibration].min()
    return Blend(inputs[train], labels[train], label).calibrate(inputs[calibration], labels[calibration])


def train(dataset_rows, end):
    keys, years, inputs, labels = dataset_rows
    numbered = {(key, year): index for index, (key, year) in enumerate(zip(keys, years))}
    models, reports, replays = {}, {}, {}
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
                changed = inputs[indices, -1] != inputs[:, -1]
                truth[changed | (target[:, 0] == 0)] = np.nan
            if label == "workload":
                truth[target[:, 0] == 0] = np.nan
            historical = fit(inputs, truth, outcomes, origin, label)
            mask = test & np.isfinite(truth)
            report[label] = metrics(historical, inputs[mask], truth[mask])
            if horizon in YEARS:
                values, _ = historical.outcomes(inputs[test])
                for key, vector, guess, actual in zip(keys[test], inputs[test], values, truth[test]):
                    pos = POSITIONS[int(vector[-1])]
                    if not column:
                        replay[key] = [pos, round(float(guess), 3), int(actual)]
                    else:
                        scale = MAX_WEEKS if label == "workload" else ROLES[pos][1]
                        supported = label == "workload" or (historical.sizes[int(vector[-1])] >= 35 and ROLES[pos][0] != "roster")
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
    return models, reports, replays


def forecast(models, inputs, detailed=True):
    result = [[] for _ in inputs]
    for horizon in range(1, 11):
        activity, _ = models[horizon, "roster"].outcomes(inputs)
        weeks, week_parts = models[horizon, "workload"].outcomes(inputs)
        production = models[horizon, "production"]
        bands, parts = production.outcomes(inputs)
        for index, vector in enumerate(inputs):
            pos = int(vector[-1])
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
        adjusted[2] = active_weeks
        adjusted[5] = int(active_weeks > 0)
    elif vector[2] >= 0 or availability == 0:
        adjusted[2] = min(MAX_WEEKS, vector[2] * availability)
    adjusted[3] = vector[3] * opportunity * efficiency * availability
    adjusted[4] *= efficiency
    if availability == 0 or active_weeks == 0:
        adjusted[5] = 0
        adjusted[3] = 0
    return adjusted
