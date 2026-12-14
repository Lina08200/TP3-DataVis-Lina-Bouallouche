const width = 800;
const height = 650;

const couleurManquante = "#bdbdbd";

// Creation du SVG
const svg = d3.select("#map")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

// Projection geographique
const projection = d3.geoConicConformal()
    .center([2.454071, 46.279229])
    .scale(2800)
    .translate([width / 2, height / 2]);

// Generateur de chemins
const path = d3.geoPath()
    .projection(projection);

// Echelle de couleurs
const color = d3.scaleSequential(d3.interpolateBlues)
    .clamp(true);

// Tooltip
const tooltip = d3.select("#tooltip");

// Annees disponibles
const annees = [
    "2009", "2011", "2013", "2015",
    "2017", "2019", "2021"
];

let anneeChoisie = "2009";
let typeChoisi = "Tous les déchets";

// Formatage des nombres
function formatNombre(value) {
    return value.toLocaleString("fr-FR", {
        maximumFractionDigits: 2
    });
}

// Chargement des fichiers
Promise.all([
    d3.csv("data/SINOE14_TonnageDecheterieParTypeDechet.csv"),
    d3.json("data/departements-version-simplifiee.geojson")
]).then(function([data, json]) {

    // Conversion des tonnages en nombres
    data.forEach(function(row) {
        row.TONNAGE_T = parseFloat(
            row.TONNAGE_T.replace(",", ".")
        );
    });

    // Recuperation des types de dechets
    const typesDechets = [
        ...new Set(data.map(row => row.L_TYP_REG_DECHET))
    ].filter(type => type && type.trim() !== "")
     .sort();

    // Ajout de la categorie Tous les dechets
    const options = [
        "Tous les déchets",
        ...typesDechets
    ];

    // Remplissage du menu deroulant
    d3.select("#type-dechet")
        .selectAll("option")
        .data(options)
        .join("option")
        .attr("value", d => d)
        .text(d => d);

    d3.select("#type-dechet")
        .property("value", typeChoisi);

    // Indexation des donnees par departement
    const dataParDepartement = d3.group(
        data,
        d => d.C_DEPT
    );

    // Jointure des donnees avec le GeoJSON
    json.features.forEach(function(departement) {

        const codeDept = departement.properties.code;

        departement.properties.valeursParAnnee = {};

        const lignes = dataParDepartement.get(codeDept) || [];

        lignes.forEach(function(row) {

            const annee = row.ANNEE;
            const type = row.L_TYP_REG_DECHET;

            // Creation du dictionnaire pour chaque annee
            if (!departement.properties.valeursParAnnee[annee]) {

                departement.properties.valeursParAnnee[annee] = {};
            }

            // Stockage des tonnages valides
            if (Number.isFinite(row.TONNAGE_T)) {

                departement.properties.valeursParAnnee[annee][type]
                    = row.TONNAGE_T;
            }
        });
    });

    // Recuperation du tonnage
    function getTonnage(d, annee) {

        const valeurs = d.properties.valeursParAnnee[annee];

        // Absence de donnees
        if (!valeurs) {
            return undefined;
        }

        // Somme des types de dechets disponibles
        if (typeChoisi === "Tous les déchets") {

            const tonnages = Object.values(valeurs)
                .filter(v => Number.isFinite(v));

            if (tonnages.length === 0) {
                return undefined;
            }

            return d3.sum(tonnages);
        }

        // Tonnage du type selectionne
        return valeurs[typeChoisi];
    }

    // Creation de la legende
    function drawLegend(hasData) {

        const legendWidth = 460;
        const legendHeight = 65;
        const margin = 45;
        const barWidth = legendWidth - 2 * margin;

        // Suppression de l'ancienne legende
        d3.select("#legend-scale")
            .selectAll("*")
            .remove();

        // Absence de donnees
        if (!hasData) {

            d3.select("#legend-scale")
                .append("p")
                .text("Aucun tonnage disponible.");

            return;
        }

        // Creation du SVG de la legende
        const legendSvg = d3.select("#legend-scale")
            .append("svg")
            .attr("viewBox",
                `0 0 ${legendWidth} ${legendHeight}`);

        const [min, max] = color.domain();

        // Cas ou toutes les valeurs sont identiques
        if (min === max) {

            legendSvg.append("rect")
                .attr("x", margin)
                .attr("y", 5)
                .attr("width", barWidth)
                .attr("height", 18)
                .attr("fill", color(min));

            legendSvg.append("text")
                .attr("x", legendWidth / 2)
                .attr("y", 43)
                .attr("text-anchor", "middle")
                .text(formatNombre(min));

            return;
        }

        // Creation du degrade de couleurs
        const gradient = legendSvg
            .append("defs")
            .append("linearGradient")
            .attr("id", "color-gradient");

        gradient.selectAll("stop")
            .data(d3.range(0, 101))
            .join("stop")
            .attr("offset", d => `${d}%`)
            .attr("stop-color", d => d3.interpolateBlues(d / 100));

        // Rectangle contenant le degrade
        legendSvg.append("rect")
            .attr("x", margin)
            .attr("y", 5)
            .attr("width", barWidth)
            .attr("height", 18)
            .attr("fill", "url(#color-gradient)");

        // Echelle numerique de la legende
        const legendScale = d3.scaleLinear()
            .domain(color.domain())
            .range([margin, legendWidth - margin]);

        // Valeurs affichees sous le degrade
        const ticks = d3.range(5).map(
            i => min + (max - min) * i / 4
        );

        // Axe de la legende
        const legendAxis = d3.axisBottom(legendScale)
            .tickValues(ticks)
            .tickFormat(d => formatNombre(d))
            .tickSize(6);

        legendSvg.append("g")
            .attr("transform", "translate(0,23)")
            .call(legendAxis);
    }

    // Positionnement du tooltip
    function positionTooltip(event) {

        const tooltipWidth = tooltip.node().offsetWidth;
        const tooltipHeight = tooltip.node().offsetHeight;

        let x = event.clientX + 15;
        let y = event.clientY + 15;

        // Eviter que le tooltip sorte de la fenetre
        if (x + tooltipWidth > window.innerWidth) {

            x = event.clientX - tooltipWidth - 15;
        }

        if (y + tooltipHeight > window.innerHeight) {

            y = event.clientY - tooltipHeight - 15;
        }

        tooltip
            .style("left", Math.max(0, x) + "px")
            .style("top", Math.max(0, y) + "px");
    }

    // Fonction de mise a jour de la carte
    function drawMap(annee) {

        // Mise a jour du titre
        d3.select("#map-title")
            .text(typeChoisi + " - " + annee);

        // Explication du calcul du total
        d3.select("#total-note")
            .text(
                typeChoisi === "Tous les déchets"
                ? "Le tonnage total correspond à la somme des catégories de déchets disponibles pour chaque département et chaque année."
                : ""
            );

        // Recuperation des tonnages de l'annee selectionnee
        const valeurs = json.features
            .map(d => getTonnage(d, annee))
            .filter(v => Number.isFinite(v));

        // Calcul dynamique du minimum et du maximum
        color.domain(
            valeurs.length > 0
                ? d3.extent(valeurs)
                : [0, 1]
        );

        // Mise a jour de la legende
        drawLegend(valeurs.length > 0);

        // Masquage du tooltip
        tooltip.style("opacity", 0);

        // Dessin des departements
        svg.selectAll("path")
            .data(json.features)
            .join("path")
            .attr("d", path)

            // Affichage du tooltip
            .on("mouseover", function(event, d) {

                const val = getTonnage(d, annee);

                tooltip
                    .style("opacity", 1)
                    .html(`
                        <div class="tooltip-title">
                            ${d.properties.nom}
                            (${d.properties.code})
                        </div>

                        <div>${typeChoisi}</div>

                        <div>Année : ${annee}</div>

                        <div>Tonnage collecté :</div>

                        <div class="tooltip-value">
                            ${
                                Number.isFinite(val)
                                ? formatNombre(val) + " t"
                                : "Donnée indisponible"
                            }
                        </div>
                    `);

                positionTooltip(event);
            })

            // Deplacement du tooltip
            .on("mousemove", function(event) {

                positionTooltip(event);
            })

            // Masquage du tooltip
            .on("mouseout", function() {

                tooltip.style("opacity", 0);
            })

            // Transition des couleurs
            .transition()
            .duration(400)
            .style("fill", function(d) {

                const val = getTonnage(d, annee);

                return Number.isFinite(val)
                    ? color(val)
                    : couleurManquante;
            });
    }

    // Evenement du slider
    d3.select("#slider").on("input", function() {

        anneeChoisie = annees[this.value];

        d3.select("#annee-label")
            .text(anneeChoisie);

        drawMap(anneeChoisie);
    });

    // Evenement du type de dechet
    d3.select("#type-dechet").on("change", function() {

        typeChoisi = this.value;

        drawMap(anneeChoisie);
    });

    // Fin du chargement
    d3.select("#status")
        .style("display", "none");

    // Premier affichage
    drawMap(anneeChoisie);

}).catch(function(error) {

    console.error("Erreur de chargement :", error);

    d3.select("#status")
        .style("display", "block")
        .text("Impossible de charger les données.");
});