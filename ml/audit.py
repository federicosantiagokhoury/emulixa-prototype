import pandas as pd 

from dataset import load_dataset, get_model_data

def audit_dataset(df):
    """
    Inspect scientific data quality without changing
    the original dataset
    """

    X, y = get_model_data(df)

    # Attempt to interpret ingredient values as numbers.
    # Invalid entries become NaN in this temporary copy.
    numeric_X = X.apply(
        pd.to_numeric,
        errors="coerce"
    )

    # Identify rows containing missing or non-numeric values.
    missing_rows = numeric_X.isna().any(axis=1)

    # Identify physically invalid concentration ranges.
    invalid_ranges = (
        (numeric_X < 0) | (numeric_X > 100)
    ).any(axis=1)

    # Calculate totals only for complete ingredient records.
    complete_records = numeric_X.loc[~missing_rows]
    composition_totals = complete_records.sum(axis=1)

    print("\n--- Emulixa Data Quality Audit ---")

    print("Total formulations:", len(df))

    print(
        "Rows with missing/non-numeric ingredient values:",
        missing_rows.sum()
    )

    print(
        "Rows with concentrations outside 0-100%:",
        invalid_ranges.sum()
    )

    print(
        "Complete rows with listed concentrations above 100%:",
        (composition_totals > 100).sum()
    )

    print(
        "Missing stability labels:",
        y.isna().sum()
    )

    print(
        "Duplicate formulation IDs:",
        df["ID"].duplicated().sum()
    )

    print(
        "Duplicate ingredient compositions:",
        numeric_X.duplicated().sum()
    )

    print(
        "Stability label values:",
        y.dropna().unique().tolist()
    )

if __name__ == "__main__":
    df = load_dataset()
    audit_dataset(df)