function FormulationCard({ formulation }) {

    const ingredientNames = [
        'Texapon SB 3 KC',
        'Plantapon ACG 50',
        'Plantapon LC 7',
        'Plantacare 818',
        'Plantacare 2000',
        'Dehyton MC',
        'Dehyton PK 45',
        'Dehyton ML',
        'Dehyton AB 30',
        'Plantapon Amino SCG-L',
        'Plantapon Amino KG-L',
        'Dehyquart A-CA',
        'Luviquat Excellence',
        'Dehyquart CC6',
        'Dehyquart CC7 Benz',
        'Salcare Super 7',
        'Arlypon F',
        'Arlypon TT'
    ]

    const ingredients = ingredientNames.map(name => ({
        name: name,
        amount: formulation[name]
    }))
    return (
        <div className="formulation-card">
            <h2>Formulation #{formulation.ID}</h2>

            <h3>Experimental Properties</h3>

            <div className="formulation-properties">
                <div className="property-item">
                    <strong>Stability tested</strong>
                    <span>
                        {formulation.Stability_Test ? "Yes" : "No"}
                    </span>
                </div>

                <div className="property-item">
                    <strong>Turbidity</strong>
                    <span>
                        {formulation.Turbidity_NTU === "NA"
                          ? "Not available"
                          : `${formulation.Turbidity_NTU} NTU`}
                    </span>
                </div>

                <div className="property-item">
                    <strong>Viscosity</strong>
                    <span>
                        {formulation.Viscosity === "NA"
                          ? "Not available"
                          : formulation.Viscosity}
                    </span>
                </div>

                <div className="property-item">
                    <strong>Rheology Type</strong>
                    <span>
                        {formulation.Rheology_Type === "NA"
                          ? "Not available"
                          : formulation.Rheology_Type}
                    </span>
                </div>
            </div>
            

            <h3>Ingredient Composition</h3>
             <p>
                {ingredients.filter(ingredient => Number(ingredient.amount) > 0).length} of {ingredients.length} recorded ingredients used
            </p>

            <p>
                Total listed ingredient concentration (% w/w):{" "}
                {ingredients
                   .reduce((total, ingredient) => total + Number(ingredient.amount || 0), 0).toFixed(2)}
            </p>

            <p>
                Unlisted composition (% w/w): {" "}
                {(() => {
                    const total = ingredients.reduce(
                        (sum, ingredient) => sum + Number(ingredient.amount || 0),
                        0
                    );

                    return total > 100
                    ? "Invalid - listed ingredients exceed 100%"
                    : (100 - total).toFixed(2);
                })()}
            </p>

            <p>
                Composition validation:{" "}
                {(() => {
                    const total = ingredients.reduce(
                        (sum, ingredient) => sum + Number(ingredient.amount || 0),
                        0
                    );

                    const allIngredientsValid = ingredients.every(
                        (ingredient) =>
                            ingredient.amount !== null &&
                            ingredient.amount !== undefined &&
                            ingredient.amount !== "" &&
                            Number.isFinite(Number(ingredient.amount)) &&
                            Number(ingredient.amount) >= 0 &&
                            Number(ingredient.amount) <= 100
                    );

                    return allIngredientsValid && total >= 0 && total <= 100
                      ? "Pass - recorded concentrations within valid range"
                      : "Warning - invalid ingredient concentrations detected";
                })()}
            </p>

            <table>
                <thead>
                    <tr>
                        <th>Ingredient</th>
                        <th>Recorded Amount (% w/w)</th>
                    </tr>
                </thead>

                <tbody>
                    {ingredients.filter(ingredient => Number(ingredient.amount) > 0).map(ingredient=> (
                        <tr key={ingredient.name}>
                            <td>{ingredient.name}</td>
                            <td>{ingredient.amount}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

export default FormulationCard