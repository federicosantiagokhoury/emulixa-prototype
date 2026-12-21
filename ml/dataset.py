import json 
from pathlib import Path 

import pandas as pd 

# Locate the project root relative to this file.
PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Define the source dataset location.
DATASET_PATH = (
    PROJECT_ROOT
    / "data"
    / "LiquidFormulationsDataset_2023.json"
)

INGREDIENT_COLUMNS = [
    "Texapon SB 3 KC",
    "Plantapon ACG 50",
    "Plantapon LC 7",
    "Plantacare 818",
    "Plantacare 2000",
    "Dehyton MC",
    "Dehyton PK 45",
    "Dehyton ML",
    "Dehyton AB 30",
    "Plantapon Amino SCG-L",
    "Plantapon Amino KG-L",
    "Dehyquart A-CA",
    "Luviquat Excellence",
    "Dehyquart CC6",
    "Dehyquart CC7 Benz",
    "Salcare Super 7",
    "Arlypon F",
    "Arlypon TT",
]

TARGET_COLUMN = "Stability_Test"

def load_dataset(path=DATASET_PATH):
    """
    Load experimental formulation records into a DataFrame.

    This function does not clean, impute or normalise data.
    """

    path = Path(path)

    if not path.is_file():
        raise FileNotFoundError(
            f"Dataset not found: {path}"
        )

    with path.open("r", encoding="utf-8") as file:
        records = json.load(file)

    if not isinstance(records, list):
        raise ValueError(
            "Each formulation record must be a dictionary."
        )

    dataframe = pd.DataFrame.from_records(records)

    return dataframe 

def get_model_data(df):
    """
    Separate ingredient features from the stability target.

    No cleaning, imputation or model training occurs here.
    """
    required_columns = INGREDIENT_COLUMNS + [TARGET_COLUMN]

    missing_columns = [
        column 
        for column in required_columns
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Missing required columns: {missing_columns}"
        )

    X = df[INGREDIENT_COLUMNS].copy()
    y = df[TARGET_COLUMN].copy()

    return X, y 

if __name__ == "__main__":
    df = load_dataset()

    X, y = get_model_data(df)

    print("\nModel input shape:", X.shape)
    print("Target shape:", y.shape)

    print("\nFirst three target values:")
    print(y.head(3))

    # Columns that are not ingredient concentrations
    metadata_columns = [
        "ID",
        "Stability_Test",
        "Turbidity_NTU",
        "Turbidity_Error",
        "Viscosity",
        "Rheology_Type",
        "Rheology_Data",
    ]

    # Identify the ingredient columns
    ingredient_columns = [
        column 
        for column in df.columns
        if column not in metadata_columns 
    ]

    print("\nIngredient feature count:", len(ingredient_columns))
    print("Ingredient features:", ingredient_columns)

    print("\nStability outcome distribution:")
    print(df["Stability_Test"].value_counts(dropna=False))

    print("Dataset loaded successfully")
    print("Formulations:", len(df))
    print("Columns:", len(df.columns))

    print("\nFirst three records:")
    print(df.head(3).to_string(index=False))

    print("\nColumn names:")
    print(df.columns.tolist())