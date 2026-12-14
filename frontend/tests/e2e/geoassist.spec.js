import { expect, test } from "@playwright/test";

const apiUrl = process.env.QA_API_URL;
const password = process.env.QA_PASSWORD;
const testLocation = { longitude: 0, latitude: 0 };
const transparentPixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pWQAAAAASUVORK5CYII=",
  "base64"
);

function isApiResponse(response, path, method) {
  const url = new URL(response.url());
  return (
    url.pathname === `/api${path}` &&
    response.request().method() === method
  );
}

async function signIn(page, email, suppliedPassword = password) {
  await page.goto("/");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(suppliedPassword);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

async function loginThroughApi(request, email) {
  const response = await request.post(`${apiUrl}/auth/login`, {
    data: {
      email,
      password,
    },
  });

  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.data?.token).toBeTruthy();
  return body.data.token;
}

async function stubExternalMapTiles(page) {
  await page.route(
    /^https:\/\/[abc]\.tile\.openstreetmap\.org\/.+/,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/png",
        body: transparentPixel,
      })
  );
}

test("client statistics filter by period and sector without losing inactive history", async ({
  page,
}) => {
  await signIn(page, process.env.QA_CLIENT_EMAIL);
  const statisticsResponsePromise = page.waitForResponse((response) =>
    isApiResponse(response, "/interventions/statistics", "GET")
  );
  await page.getByRole("button", { name: "Statistiques", exact: true }).click();
  const statisticsResponse = await statisticsResponsePromise;
  expect(statisticsResponse.status()).toBe(200);

  await page.getByLabel("Du").fill(process.env.QA_STATS_CURRENT_DATE);
  await page.getByLabel("Au").fill(process.env.QA_STATS_CURRENT_DATE);
  const summaryMetrics = page.locator(".statistics-summary .statistics-metric");
  await expect(summaryMetrics.nth(0)).toContainText("3");
  await expect(summaryMetrics.nth(1)).toContainText("2");
  await expect(summaryMetrics.nth(2)).toContainText("60 min");

  const activeSectorRow = page
    .locator(".statistics-sector")
    .filter({ hasText: "GV-41 isolated E2E sector" });
  await expect(activeSectorRow).toContainText("3");
  await expect(activeSectorRow).toContainText("60 min");

  await page.getByLabel("Du").fill(process.env.QA_STATS_HISTORICAL_DATE);
  await expect(summaryMetrics.nth(0)).toContainText("4");
  await page.getByLabel("Au").fill(process.env.QA_STATS_HISTORICAL_DATE);
  await page
    .getByLabel("Secteur")
    .selectOption(process.env.QA_STATS_INACTIVE_SECTOR_ID);

  await expect(summaryMetrics.nth(0)).toContainText("1");
  await expect(summaryMetrics.nth(1)).toContainText("0");
  await expect(summaryMetrics.nth(2)).toContainText("Non applicable");

  const inactiveSectorRow = page
    .locator(".statistics-sector")
    .filter({ hasText: "GV-41 historical inactive sector" });
  await expect(inactiveSectorRow).toContainText("Inactif");
  await expect(inactiveSectorRow).toContainText("Non applicable");
});

test("client statistics show loading, retryable errors, and empty results", async ({
  page,
}) => {
  let requestCount = 0;
  let serveSuccessfulResponse = false;
  const releasePendingRequests = [];

  await page.route(/\/interventions\/statistics/, async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }

    requestCount += 1;

    if (!serveSuccessfulResponse) {
      await new Promise((resolve) => {
        releasePendingRequests.push(resolve);
      });
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "Statistics service temporarily unavailable.",
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          period: {
            startDate: process.env.QA_STATS_CURRENT_DATE,
            endDate: process.env.QA_STATS_CURRENT_DATE,
          },
          summary: {
            totalInterventions: 0,
            completedInterventions: 0,
            averageResolutionTime: null,
          },
          sectors: [],
          availableSectors: [],
        },
      }),
    });
  });

  await signIn(page, process.env.QA_CLIENT_EMAIL);
  await page.getByRole("button", { name: "Statistiques", exact: true }).click();
  await expect.poll(() => requestCount).toBeGreaterThan(0);
  await expect(page.locator(".statistics-loading")).toBeVisible();
  releasePendingRequests.splice(0).forEach((release) => release());

  await expect(page.locator(".statistics-error")).toContainText(
    "Statistics service temporarily unavailable."
  );
  serveSuccessfulResponse = true;
  await page
    .locator(".statistics-error")
    .getByRole("button", { name: "Réessayer" })
    .click();
  await expect(page.locator(".statistics-empty")).toBeVisible();
});

test("client creates a report, adds a note, and cannot access another client's report", async ({
  page,
  request,
}) => {
  const loginResponsePromise = page.waitForResponse((response) =>
    isApiResponse(response, "/auth/login", "POST")
  );
  await signIn(page, process.env.QA_CLIENT_EMAIL);
  const loginResponse = await loginResponsePromise;

  expect(loginResponse.status()).toBe(200);
  const clientToken = (await loginResponse.json()).data.token;
  await expect(page.getByText("Espace Client", { exact: true })).toBeVisible();
  await expect(
    page.getByText(process.env.QA_STATS_COMPLETED_30_TITLE, { exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Nouveau signalement" }).click();
  await page.locator("#site").selectOption({
    label: process.env.QA_CLIENT_SITE_LABEL,
  });
  await expect(page.locator("#title")).toHaveAttribute("required", "");
  await expect(page.locator("#description")).toHaveAttribute("required", "");

  let createRequestCount = 0;
  page.on("request", (browserRequest) => {
    if (
      isApiResponse(
        {
          url: () => browserRequest.url(),
          request: () => browserRequest,
        },
        "/interventions",
        "POST"
      )
    ) {
      createRequestCount += 1;
    }
  });

  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  expect(createRequestCount).toBe(0);

  const title = "E2E client-created intervention";
  await page.getByLabel("Titre de la panne").fill(title);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Created through the real client form.");

  const createResponsePromise = page.waitForResponse((response) =>
    isApiResponse(response, "/interventions", "POST")
  );
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);

  const created = (await createResponse.json()).data.intervention;
  expect(created.status).toBe("A_PRENDRE_EN_CHARGE");
  expect(created.siteId.name).toBe("E2E Client Site");
  expect(created.statusHistory).toHaveLength(1);

  const card = page.locator(".intervention-card").filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.click();
  await expect(
    page.getByRole("heading", { name: "Détail du signalement" })
  ).toBeVisible();
  await expect(page.getByText("Changement de statut : A_PRENDRE_EN_CHARGE"))
    .toBeVisible();
  await expect(
    page.getByText(/GV-41 E2E Client \(CLIENT\)/)
  ).toBeVisible();

  const noteText = "Client E2E history note";
  await page.getByLabel("Votre note").fill(noteText);
  const noteResponsePromise = page.waitForResponse((response) =>
    isApiResponse(response, `/interventions/${created._id}/notes`, "POST")
  );
  await page.getByRole("button", { name: "Ajouter la note" }).click();
  const noteResponse = await noteResponsePromise;
  expect(noteResponse.status()).toBe(201);

  const notedIntervention = (await noteResponse.json()).data.intervention;
  const savedNote = notedIntervention.notes.at(-1);
  expect(savedNote.text).toBe(noteText);
  expect(savedNote.authorId.name).toBe("GV-41 E2E Client");
  expect(savedNote.authorId.role).toBe("CLIENT");
  expect(Number.isNaN(Date.parse(savedNote.createdAt))).toBe(false);
  await expect(page.getByText(noteText)).toBeVisible();
  await expect(
    page.locator(".intervention-notes [role='status']")
  ).toHaveText("Note ajoutée avec succès.");

  const otherClientToken = await loginThroughApi(
    request,
    process.env.QA_OTHER_CLIENT_EMAIL
  );
  const otherClientList = await request.get(`${apiUrl}/interventions`, {
    headers: { Authorization: `Bearer ${otherClientToken}` },
  });
  expect(otherClientList.status()).toBe(200);
  const otherClientBody = await otherClientList.json();
  expect(
    otherClientBody.data.interventions.some(
      (intervention) => intervention._id === created._id
    )
  ).toBe(false);

  const unauthorizedNote = await request.post(
    `${apiUrl}/interventions/${created._id}/notes`,
    {
      headers: { Authorization: `Bearer ${otherClientToken}` },
      data: { text: "Not authorized" },
    }
  );
  expect(unauthorizedNote.status()).toBe(403);

  const technicianToken = await loginThroughApi(
    request,
    process.env.QA_GEO_TECH_EMAIL
  );
  const technicianNote = await request.post(
    `${apiUrl}/interventions/${created._id}/notes`,
    {
      headers: { Authorization: `Bearer ${technicianToken}` },
      data: { text: "Not assigned" },
    }
  );
  expect(technicianNote.status()).toBe(403);

  expect(clientToken).toBeTruthy();
});

test("invalid credentials and API failures are shown without a false login", async ({
  page,
}) => {
  const invalidLoginPromise = page.waitForResponse((response) =>
    isApiResponse(response, "/auth/login", "POST")
  );
  await signIn(page, process.env.QA_CLIENT_EMAIL, `${password}-invalid`);
  const invalidLogin = await invalidLoginPromise;
  expect(invalidLogin.status()).toBe(401);
  await expect(page.getByRole("alert")).toContainText(
    "Invalid email or password."
  );

  let simulatedStatus;
  await page.route("**/api/auth/login", async (route) => {
    simulatedStatus = 503;
    await route.fulfill({
      status: simulatedStatus,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "QA service unavailable",
      }),
    });
  });

  await page.getByLabel("Adresse e-mail").fill(process.env.QA_CLIENT_EMAIL);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "QA service unavailable"
  );
  expect(simulatedStatus).toBe(503);
  await expect(
    page.getByText("Espace client", { exact: true })
  ).toHaveCount(0);
});

test("granted geolocation renders the map marker and nearby results", async ({
  browser,
}) => {
  const context = await browser.newContext({
    geolocation: testLocation,
    permissions: ["geolocation"],
  });

  try {
    const geoPage = await context.newPage();
    const pageErrors = [];
    let validPositionRequest = false;
    geoPage.on("pageerror", (error) => pageErrors.push(error.name));
    geoPage.on("request", (browserRequest) => {
      if (
        browserRequest.url().includes("/technicians/me/position") &&
        browserRequest.method() === "PATCH"
      ) {
        const coordinates =
          browserRequest.postDataJSON()?.location?.coordinates;
        validPositionRequest =
          Array.isArray(coordinates) &&
          coordinates.length === 2 &&
          coordinates.every(Number.isFinite) &&
          coordinates[0] === testLocation.longitude &&
          coordinates[1] === testLocation.latitude;
      }
    });
    await stubExternalMapTiles(geoPage);

    const positionResponsePromise = geoPage.waitForResponse((response) =>
      isApiResponse(response, "/technicians/me/position", "PATCH")
    );
    const nearbyResponsePromise = geoPage.waitForResponse((response) =>
      isApiResponse(
        response,
        "/technicians/me/nearby-interventions",
        "GET"
      )
    );
    const loginResponsePromise = geoPage.waitForResponse((response) =>
      isApiResponse(response, "/auth/login", "POST")
    );

    await signIn(geoPage, process.env.QA_GEO_TECH_EMAIL);
    const loginResponse = await loginResponsePromise;
    const [positionResponse, nearbyResponse] = await Promise.all([
      positionResponsePromise,
      nearbyResponsePromise,
    ]);

    expect(loginResponse.status()).toBe(200);
    expect(positionResponse.status()).toBe(200);
    expect(nearbyResponse.status()).toBe(200);
    expect(validPositionRequest).toBe(true);

    const permissionState = await geoPage.evaluate(async () =>
      (await navigator.permissions.query({ name: "geolocation" })).state
    );
    expect(permissionState).toBe("granted");

    const nearbyBody = await nearbyResponse.json();
    const nearby = nearbyBody.data.interventions;
    const displayedTitles = await geoPage
      .locator(".nearby-results .nearby-card h3")
      .allTextContents();
    expect(nearby.map((item) => item.title)).toEqual([
      process.env.QA_GEO_NEAR_TITLE,
      process.env.QA_GEO_LIFECYCLE_TITLE,
    ]);
    expect(nearby.map((item) => item.title)).not.toContain(
      process.env.QA_GEO_FAR_TITLE
    );
    expect(
      nearby.every((item, index) => {
        return index === 0 || item.distanceKm >= nearby[index - 1].distanceKm;
      })
    ).toBe(true);
    expect(displayedTitles).toEqual(nearby.map((item) => item.title));

    await expect(geoPage.locator(".leaflet-container")).toBeVisible();
    await expect(
      geoPage.locator(
        '.leaflet-overlay-pane path.leaflet-interactive[stroke="#137b80"]'
      )
    ).toHaveCount(1);
    await expect(geoPage.getByText("Ma position", { exact: true })).toBeVisible();
    expect(pageErrors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("denied geolocation shows a clear error and sends no position update", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const browserCdp = await browser.newBrowserCDPSession();

  try {
    const page = await context.newPage();
    const { browserContextIds } = await browserCdp.send(
      "Target.getBrowserContexts"
    );
    expect(browserContextIds).toHaveLength(1);
    await browserCdp.send("Browser.setPermission", {
      permission: { name: "geolocation" },
      setting: "denied",
      origin: new URL(process.env.QA_FRONTEND_URL).origin,
      browserContextId: browserContextIds[0],
    });

    let positionRequests = 0;
    page.on("request", (browserRequest) => {
      if (
        browserRequest.url().includes("/technicians/me/position") &&
        browserRequest.method() === "PATCH"
      ) {
        positionRequests += 1;
      }
    });
    const loginResponsePromise = page.waitForResponse((response) =>
      isApiResponse(response, "/auth/login", "POST")
    );
    await signIn(page, process.env.QA_DENIED_TECH_EMAIL);
    const loginResponse = await loginResponsePromise;

    expect(loginResponse.status()).toBe(200);
    const permissionState = await page.evaluate(async () =>
      (await navigator.permissions.query({ name: "geolocation" })).state
    );
    expect(permissionState).toBe("denied");
    await expect(page.getByRole("alert")).toContainText(
      "Permission GPS refusée."
    );
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    await expect(
      page.getByText("Vous n'avez aucune mission affectée pour le moment.")
    ).toBeVisible();
    expect(positionRequests).toBe(0);

    const missionsResponsePromise = page.waitForResponse((response) =>
      isApiResponse(response, "/technicians/me/interventions", "GET")
    );
    await page.getByRole("button", { name: "Actualiser", exact: true }).click();
    expect((await missionsResponsePromise).status()).toBe(200);
    await expect(
      page.getByText("Vous n'avez aucune mission affectée pour le moment.")
    ).toBeVisible();
  } finally {
    await context.close();
    await browserCdp.detach();
  }
});

test("unavailable and timed-out geolocation providers show their fallbacks", async ({
  browser,
}) => {
  const cases = [
    { code: 2, message: "Position GPS indisponible." },
    { code: 3, message: "La demande GPS a expiré." },
  ];

  for (const scenario of cases) {
    const context = await browser.newContext();

    try {
      const page = await context.newPage();
      await page.addInitScript((code) => {
        Object.defineProperty(navigator, "geolocation", {
          configurable: true,
          value: {
            getCurrentPosition(_success, error) {
              error({ code });
            },
          },
        });
      }, scenario.code);

      let positionRequests = 0;
      page.on("request", (browserRequest) => {
        if (
          browserRequest.url().includes("/technicians/me/position") &&
          browserRequest.method() === "PATCH"
        ) {
          positionRequests += 1;
        }
      });

      const loginResponsePromise = page.waitForResponse((response) =>
        isApiResponse(response, "/auth/login", "POST")
      );
      await signIn(page, process.env.QA_DENIED_TECH_EMAIL);
      expect((await loginResponsePromise).status()).toBe(200);
      await expect(page.getByRole("alert")).toContainText(scenario.message);
      await expect(page.locator(".leaflet-container")).toHaveCount(0);
      expect(positionRequests).toBe(0);
    } finally {
      await context.close();
    }
  }
});

test("technician claims, notes, starts, and completes a mission in the UI", async ({
  browser,
}) => {
  const context = await browser.newContext({
    geolocation: testLocation,
    permissions: ["geolocation"],
  });

  try {
    const page = await context.newPage();
    await stubExternalMapTiles(page);

    const loginResponsePromise = page.waitForResponse((response) =>
      isApiResponse(response, "/auth/login", "POST")
    );
    const nearbyResponsePromise = page.waitForResponse((response) =>
      isApiResponse(
        response,
        "/technicians/me/nearby-interventions",
        "GET"
      )
    );
    await signIn(page, process.env.QA_GEO_TECH_EMAIL);
    expect((await loginResponsePromise).status()).toBe(200);
    expect((await nearbyResponsePromise).status()).toBe(200);

    const nearbyCard = page
      .locator(".nearby-card")
      .filter({ hasText: process.env.QA_GEO_LIFECYCLE_TITLE });
    await expect(nearbyCard).toBeVisible();

    const assignmentResponsePromise = page.waitForResponse((response) =>
      new URL(response.url()).pathname.includes("/assign")
    );
    await nearbyCard
      .getByRole("button", { name: "Prendre en charge" })
      .click();
    expect((await assignmentResponsePromise).status()).toBe(200);

    const missionCard = page
      .locator(".mission-card")
      .filter({ hasText: process.env.QA_GEO_LIFECYCLE_TITLE });
    await expect(missionCard).toBeVisible();
    await expect(missionCard).toContainText("Affectée");
    await expect(missionCard).toContainText(
      "Changement de statut : AFFECTEE"
    );

    const technicianNote = "Technician E2E history note";
    await missionCard.getByLabel("Votre note").fill(technicianNote);
    const noteResponsePromise = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/notes")
    );
    await missionCard
      .getByRole("button", { name: "Ajouter la note" })
      .click();
    const noteResponse = await noteResponsePromise;
    expect(noteResponse.status()).toBe(201);
    const noteBody = (await noteResponse.json()).data.intervention;
    const savedNote = noteBody.notes.at(-1);
    expect(savedNote.text).toBe(technicianNote);
    expect(savedNote.authorId.name).toBe("GV-41 E2E Geolocation Technician");
    expect(savedNote.authorId.role).toBe("TECHNICIEN");
    expect(Number.isNaN(Date.parse(savedNote.createdAt))).toBe(false);
    await expect(missionCard).toContainText(technicianNote);

    const startResponsePromise = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/start")
    );
    await missionCard.getByRole("button", { name: "Démarrer" }).click();
    expect((await startResponsePromise).status()).toBe(200);
    await expect(missionCard).toContainText("En cours");
    await expect(missionCard).toContainText(
      "Changement de statut : EN_COURS"
    );

    const completeResponsePromise = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith("/complete")
    );
    await missionCard.getByRole("button", { name: "Terminer" }).click();
    expect((await completeResponsePromise).status()).toBe(200);
    await expect(missionCard).toContainText("Terminée");
    await expect(missionCard).toContainText(
      "Changement de statut : TERMINEE"
    );
    await expect(missionCard).toContainText(
      "Cette intervention est clôturée. L'ajout de notes est désactivé."
    );
  } finally {
    await context.close();
  }
});
