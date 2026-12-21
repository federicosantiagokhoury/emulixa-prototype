import pandas as pd

from dataset import load_dataset, get_model_data

def explore_dataset():
    df = load_dataset()
    X, y = get_model_data(df)

    print("\n--- Emulixa Exploratory Analysis ---")

    # 1. Stability outcome distribution
    print("\nStability outcome counts:")
    print(y.value_counts())

    print("\nStability outcome percentages:")
    print((y.value_counts(normalize=True) * 100).round(1))

    # 2 Divide formulations by observed outcome
    stable = X.loc[y == True]
    unstable = X.loc[y == False]

    # 3. Calculate how frequently each ingredient is used
    # in each outcome group.
    presence = pd.DataFrame({
        "Stable (%)": (stable.gt(0).mean() * 100),
        "Unstable (%)": (unstable.gt(0).mean() * 100)
    })

    # 4. Compare ingredient-use frequencies
    presence["Difference (pp)"] = (
        presence["Stable (%)"] - presence["Unstable (%)"]
    )

    # 5. Show the largest absolute differences first
    presence = presence.reindex(
        presence["Difference (pp)"]
        .abs()
        .sort_values(ascending=False)
        .index 
    )

    print("\nTop 8 ingredient presence differences:")
    print(presence.head(8).round(2).to_string())

    # 6. Investigate listed formulation concentrations
    totals = X.sum(axis=1)

    print("\nListed ingredient concentration totals:")
    print(totals.describe().round(2))

if __name__ == "__main__":
    explore_dataset()