module.exports = function () {
  const pathPrefix = process.env.ELEVENTY_PATH_PREFIX || "/";
  const siteUrl = (process.env.SITE_URL || "https://captain-hawk.github.io/trainee-customs-learning").replace(/\/$/, "");
  return {
    name: "Customs Legislation Repository",
    tagline: "Mauritius customs law, explained",
    pathPrefix,
    siteUrl,
    pdfPath: "/print/customs-legislation-repository.pdf"
  };
};
