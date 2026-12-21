from dataset import load_dataset, get_model_data

from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)
import numpy as np 

def evaluate_model(name, model, X_test, y_test):
    predictions = model.predict(X_test)

    print(f"\n--- {name} ---")

    print("Accuracy:",
          round(accuracy_score(y_test, predictions), 3))

    print("Balanced accuracy:",
          round(balanced_accuracy_score(y_test, predictions), 3))

    print("Stable precision:",
          round(precision_score(
              y_test, predictions, pos_label=True,
              zero_division=0
          ), 3))

    print("Stable recall:",
          round(recall_score(
              y_test, predictions, pos_label=True,
              zero_division=0
          ), 3))

    print("Stable F1:",
          round(f1_score(
              y_test, predictions, pos_label=True,
              zero_division=0
          ), 3))

    print("Confusion matrix:")
    print(confusion_matrix(
        y_test, predictions, labels=[False, True]
    ))

def main():
    df = load_dataset()
    X, y = get_model_data(df)

    # Reserve 20% of the formulations for evaluation.
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=42,
        stratify=y
    )

    print("--- Dataset split ---")
    print("Training formulations:", len(X_train))
    print("Testing formulations:", len(X_test))

    # Baseline: always predict the majority class.
    dummy = DummyClassifier(strategy="most_frequent")

    # Learn from scaled ingredient concentrations.
    logistic = make_pipeline(
        StandardScaler(),
        LogisticRegression(
            solver="liblinear",
            max_iter=2000,
            random_state=42
        )
    )

    # Train only on the training subset.
    dummy.fit(X_train, y_train)
    logistic.fit(X_train, y_train)
    assert np.isfinite(X_train.to_numpy(dtype=float)).all()
    assert np.isfinite(X_test.to_numpy(dtype=float)).all()

    assert np.isfinite(
        logistic.named_steps["logisticregression"].coef_).all()

    assert np.isfinite(
        logistic.predict_proba(X_test)
    ).all()

    print("\nNumerical sanity checks passed.")


    # Evaluate both models on the same held out records.
    evaluate_model(
        "Majority-class baseline",
        dummy, X_test, y_test
    )

    evaluate_model(
        "Logistic regression",
        logistic, X_test, y_test
    )

    # Select one formulation from the held out test set
    sample = X_test.iloc[[0]]

    # Retrieve the original formulation ID.
    sample_id = df.loc[sample.index[0], "ID"]

    # Retrieve the experimental outcome
    actual_stability = y_test.loc[sample.index[0]]

    # Predict stability using ingredient concentrations
    predicted_stability = logistic.predict(sample)[0]

    # Find the probability corresponding to the stable class
    model_classes = list(
        logistic.named_steps["logisticregression"].classes_
    )

    stable_index = model_classes.index(True)

    stable_probability = logistic.predict_proba(
        sample
    )[0][stable_index]

    print("\n--- Held out formulation prediction ---")

    print("Formulation ID:", sample_id)

    print(
        "Actual stability:",
        "Stable" if actual_stability else "Unstable"
    )

    print(
        "Predicted stability:",
        "Stable" if predicted_stability else "Unstable"
    )

    stable_class_index = list(logistic.classes_).index(True)

    probability_stable = logistic.predict_proba(
        sample
    )[0, stable_class_index]

    print(
        "Model-estimated probability of stability:",
        f"{probability_stable:.1%}"
    )

if __name__ == "__main__":
    main()