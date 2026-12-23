# Optimizar - The Game

Play.html requires an internet connection and a game account. For accounts use Node 24, npm ci and npm run dev. For production run npm run build and serve dist over HTTPS.

## Game accounts

Optimizar_Game already has the schema. For a fresh Supabase project with pgcrypto in extensions, run schema.sql, gameplay.sql and questions.sql in order. Provision the intended owner game account before running branching.sql once in a single transaction. Then run timing.sql, clock.sql, missions.sql, accounts-only.sql, map-editor.sql, interactions.sql, map-builder.sql, buildings.sql, interiors.sql, portals.sql, camera-characters.sql, map-version-deletion.sql, equipment.sql, responses.sql and start-events.sql in order. The migration pins the existing owner account ID. A later signup cannot claim access. Keep game_private outside the exposed schemas. The client uses game_account and game_story RPCs. Supabase Auth is unused.

Copy .env.example to .env.local and set VITE_SUPABASE_PROJECT_ID and VITE_SUPABASE_PUBLISHABLE_KEY. Use only the sb_publishable_ key. Set both variables in Netlify before deploying. Never put private keys in Vite settings.

Choose Sign up and enter a username (1–30 characters), email and password. The username is a display name and can be shared by multiple players. Returning players log in with email and password. Signup signs you in immediately. Email addresses are unverified and there is no password recovery. Use a unique password of at least 8 characters (maximum 72 UTF-8 bytes). Passwords use bcrypt cost 12. The tab stores a bearer token in sessionStorage. Sessions expire after 24 hours. Sign out to revoke the token. Keep scripts trusted and add gateway rate limiting before broad public use. Database throttling uses 10 attempts per address and 60 per IP in ten minutes, with a shared fallback when no IP is available.

## Story editor

Sign into the hosted game using the existing owner account. Open Story editor from the gate, game-over screen, or Account menu. The database checks the live session, pinned user ID and account email for every editor read and publish. Published dialogue and effects are available to signed-in players. Keep private information out of story content.

1. Select a module or choose New module. Use a unique code such as D1M2.
2. Select a card to change its speaker, dialogue and answers. Use Go to or Create linked node for each answer. Arrows show the connections. A dialogue node has one Continue button. A question has at least two choices. Start with either type.
3. Set score changes on each answer. Minimum scores hide unavailable choices. Leave at least one unconditional choice. A condition node chooses the first matching route automatically. Put the unconditional fallback last.
   Set **Delay before next dialogue (real seconds)** on each choice or route. Five real seconds equal one game minute. A 300-second delay waits 60 game minutes (five real minutes). Enter 0 for immediate delivery or up to 86400 seconds per link. Automatic condition routes add their delays to the selected answer. Delays apply to completion and dismissal dialogue too. The clock starts at Day 1, 8:00 AM. It advances while away, rolls over at midnight, and resets with a full restart. Preview includes a Skip wait button. Publish to store delays in dialogue_choices.delay_seconds. Players use a server deadline. Time away counts toward the wait.

4. End each path with Complete or Game over. For an optional follow-up, publish the destination module first and select it under Offer next module on a Complete node. Players enter via a linked portal or a matching building on the same map. Publishing does not change map buildings.
5. Preview from 0 and try each path. Publish saves the whole graph atomically and updates its revision. Draft edits live in memory until published. Reload the editor if someone else published first. No loops or unreachable nodes are allowed.

D1M1 starts at the factory gate. A serious violation leads directly to Game over. Otherwise a cumulative attribute below zero ends the run. Scores carry through linked modules. Attributes shows seven scores. Account settings offers a full restart. Restart keeps notes and signed-in decision history. Previously completed runs keep their outcomes. Restart to play the new version. If an active module changes revision, the player is prompted to restart.

The hosted game reads published stories from Supabase. Both builds require a valid game session. Rebuild with npm run build and node standalone.mjs. Run node test.mjs for mocked signed-in gameplay, node auth-test.mjs for mocked account UI, and node questions-test.mjs for branch logic and the mocked editor workflow.

## Building missions

Apply missions.sql once after clock.sql before deploying the new client. Back up published stories first. The migration keeps the gate dialogue, adds a required HR visit after each successful D1M1 ending and increments its revision. Existing follow-up links are retained. Empty links lead to D1M2. If D1M2 is missing, the migration creates an editable HR introduction. Active D1M1 players need to restart. Completed runs retain their outcomes.

In Story editor, select the card that leads to an ending. Under the desired answer choose **+ Insert exploration**. The editor keeps the previous destination under **On arrival**. Choose **Mission target** or **Pick on map**, edit the mission title and instructions, then preview and simulate entering the building. Check that all intended paths pass through the mission before publishing. For multiple destinations, chain exploration cards. Each card requires one target. A Complete card controls which module is offered afterward.

Players walk with WASD or arrows. Press E or select the nearby prompt to ask the gate guard, read a green signboard or enter a building. The guard gives directions for the current exploration target. Clues are optional. Walking up to a door reveals its building label and updates the discovery count. Entering the target advances the story.

Mission progress is saved with the current story node. Walking position and discovered labels persist in the browser for the current account and run. Restarting starts a new map. On another device, players resume at the last building or a marker still present in the current module. Otherwise they start at the gate. The server checks the active mission, target and route, while the client detects physical proximity.

Rebuild Play.html after changing the public Supabase settings.
For an isolated database regression test, run `npm install --prefix .mission-test --no-save --ignore-scripts @electric-sql/pglite@0.6.3` and `node .mission-test/test.mjs`. This runs the migrations in memory with a test session.

## Campus map editor

Run map-editor.sql once after the missions migration before publishing maps. The migration adds an empty layout to existing modules. It preserves the account and owner checks, story links and current revisions. The editor blocks publishing a new layout if the database lacks map support.

1. Open **Map editor** from the Story Editor toolbar to edit the current module. To choose a mission target, select an exploration card first and use **Pick on map**.
2. Click a building or its entrance dot to target it. For a custom marker, select **+ Character**, **+ Object** or **+ Sign**, then click walkable ground. Drag the marker to reposition it. Select **+ Trigger zone** and drag a rectangle for an invisible area. The center must be reachable.
3. Set the name, interaction text and visibility. Elements can be available throughout this module or only during one exploration card. Select **Use as target** to connect a marker or zone to the selected exploration card. Assign a different target before deleting a linked marker.
4. Choose **Apply map** to update the draft. Review the mission title, instructions and **On arrival** link. Preview simulates the target event. **Publish** saves the entire module and layout together and increments its revision. Canceling the map dialog discards only its pending edits.

In the game, approach a character, object or sign and press E. Walk into a zone to trigger it. If a target has interaction text, choose Continue to advance. For branching conversations, connect the target to a dialogue or question card. Objects can grant items through interaction rules. The original campus has seven fixed buildings, a guard and road signs. Custom campuses use the assigned building layout and their own interaction markers. Each module supports up to 60 custom elements.

## Interaction rules and inventory

Apply interactions.sql once after map-editor.sql. Existing stories initially have no rules. To create a pass-check scenario without coding, follow these steps.

1. Open an exploration card. Set HR as the final mission target and add an envelope object in **Pick on map**. Add a supervisor and use **+ Conversation topic** for a question and reply. Choose **Apply map**.
2. Under **Objectives and item rules**, choose **+ Interaction rule**. Set the target to the envelope, enter “Pick up your pass” as the objective, keep it required and enter “Gate pass” under **Give item**.
3. Add a rule for the supervisor. Set **Requires item** to “Gate pass” and **Missing item message** to “Collect your envelope at the gate first.” Choose Required or Optional.
4. Add a final rule for HR to award “Employee ID”. The final destination always comes last, even when it has no rule. A later module can require “Employee ID”. Use the exact same capitalization. Make sure each route can supply every required item. The editor checks local dependency cycles but cannot guarantee a path across modules.
5. Preview the route and try visiting HR early. Use **Simulate carrying** for items supplied outside the current module. Publish after checking all branches.

Each exploration card can have up to 32 distinct interaction targets. Characters can have eight optional question-and-reply topics. Link the final target to a story question for branching decisions. Character questions alone do not award items. Players use the interaction button to finish a task. Optional tasks can be skipped.

Supabase saves the active objective checklist and unique item names with the player's current run. Items are reusable, carry through module changes and reset on full restart. A new mission starts a fresh checklist. The server checks mission state, revision, required items and tasks using published rules. Position and physical proximity are checked by the client.

## Map builder (Phase 5A)

Run map-builder.sql once after the story migrations. Sign in as the game owner and open **Story editor → Map builder**. **Map editor** still edits interactions on the existing campus. Map builder has a separate library of layouts and does not modify any story or player position.

1. Name the map. Choose 8–256 columns and rows and 0.1–20 meters per tile. Select **Apply dimensions**. A 60 by 36 map at 0.5 meters per tile represents 30 by 18 meters. Resizing preserves the top left. Shrinking crops tiles and props outside the bounds.
2. Choose grass, soil, concrete, road or path. Drag with **Paint** using a 1, 3 or 5 tile brush. **Rectangle** fills the selection and shows width, height and area. Paint grass to clear a road. Use **Undo** and **Redo** or Ctrl+Z and Ctrl+Shift+Z for up to 60 edits.
3. Click a prop, then click the map to place it. Use **Move** to drag it or **Remove prop** to delete it. Disable **Snap to grid** for free placement. Terrain remains tile based. Each map supports up to 500 props.
4. **Import PNG** adds a sprite to this layout. Use transparent PNGs up to 4 MB and 4096 pixels per side. The builder re-encodes the sprite at up to 64 pixels per side with 16 pixels per tile. Up to 16 imported sprites are saved with the layout. PNGs are props, not blueprint overlays.
5. Use the scroll wheel to zoom at the cursor, **Pan** or Space+drag to move, and **Fit** to recenter. **Walk preview** starts at the player start on maps with buildings, or in the current view for terrain alone. Use WASD or arrows, then Escape to return. Props are decorative and have no collision in this phase.
6. **Save draft** writes to Supabase. **Publish map** saves a version without replacing the game campus. **Load as draft** opens an earlier snapshot locally until saved. **Save a copy** creates an independent layout. If someone edits the same map, save a copy or reload the latest draft.

For browser tests using the local database engine installed above, run npm run build and node .mission-test/builder.mjs. Tests use an isolated database and do not create live maps.

## Building designer and playable campuses (Phase 5B)

Apply buildings.sql once after map-builder.sql. Existing modules continue to use the original campus. Existing saved terrain layouts can be opened and edited in Map builder.

1. Choose **Office**, **Factory** or **Warehouse** under Buildings. Click **+ Place building**, then the center of the footprint. **Move** selects and drags buildings. With snapping off, buildings move in quarter-tile increments.
2. In **Building properties**, choose a unique name, width and depth in tiles, wall and roof colors, and the entrance side. Use **Rotate 90°** to turn the footprint and doorway clockwise. Duplicate places another copy with its own ID. Up to 60 buildings are supported. Leave one tile clear around buildings and extra space in front of each door. The minimum footprint is 3 × 3 tiles.
3. **Set player start** places a blue dot on open ground. Without a custom start the player begins near the bottom left. **Show collision** outlines blocked footprints. Test walking in **Walk preview**. Doors show their names on approach. Building interiors are not part of this phase.
4. **Publish map** saves an immutable snapshot. Close the builder. In Story editor click **Default campus** or the current map name beside Location. Select a published version. **Use default campus** switches back. Choose Latest to follow new publications or Pin a version to keep a specific snapshot.
5. Check each exploration card and interaction rule. Building targets reconnect by stable ID or matching name. Use **Pick on map** for unmatched targets. Reposition any old markers outside buildings and inside the new boundaries. The original guard, signs and cutting room belong to the default campus. Use characters and signs in Map editor for custom directions.
6. Publish the module separately. Press E at an entrance to trigger its assigned mission or rule. Assign the same map version to linked modules to keep the same location. Local position and discovered labels are scoped by player, run and campus version.

The local integration test in .mission-test/builder.mjs creates a test layout, publishes it, assigns it to D1M1, plays through HR and switches back to the original campus in D1M2.

## Interior editor and libraries (Phase 5C)

Apply interiors.sql after buildings.sql. The private validators accept floor plans embedded in map snapshots. Existing versions stay unchanged.

Open Map builder. Use Tools → Move to select a building, then Edit interior or Use HR floor plan. The HR preset follows Map/HR_map.png at an approximate scale. Each building has one floor with a shared entrance and exit. Subdivide it with walls and paint doorways through them. Set entrance / exit places the blue marker. Use Walk preview to check routes. Apply interior, save the campus draft and publish the map.

Terrain includes water, wood, floor tile and sand. Items includes solid furniture and walls, walkable doorways and decorative props. Paint floor over solid tiles to erase them. Use Move or Remove prop for decorations. Import PNG adds a decorative sprite to the current layout, scaled to at most 64 pixels per side. Each layout has 16 upload slots and the campus and interiors share the overall save limit.

Press E at a building and again at the marked exit to complete a visit. Buildings without interiors keep their previous behavior. Check that water and solid tiles leave routes to every mission destination. Validation checks clearance at entrances and starts, not connectivity across the whole map.

## Portal editor (Phase 5C.1)

Apply portals.sql after interiors.sql with the story owner provisioned. Factory Map-1 is a separate editable conversion of the original buildings, paths, trees and start. The legacy campus and its scripted guard, signs and Cutting scene stay in the original game. Configure story markers and destinations separately on the new campus.

1. Open an independent destination such as Office - HR. Set its player start and publish the map.
2. Open Factory Map-1. Select Tools → Move and click HR. Choose Portal editor, a published map and a version. Click a walkable tile in the preview or use the player start. Link map replaces an embedded interior after confirmation.
3. Use Walk preview. Press E at HR to enter and E at the marked return point to go back. An onward building can link to another map. Mission credit is evaluated on return to the root campus.
4. Publish the factory and assign that version in Story editor. Check mission markers before publishing the module. Links follow the latest publication unless pinned.

Destinations are resolved server-side from the owner's immutable versions, limited to 24 distinct linked snapshots and 3.5 MB of linked layouts per root. The portal editor supports two-way building entrances. Each destination has one return point per incoming link.

## Camera and characters (Phase 5C.2)

Apply camera-characters.sql after portals.sql. Existing layouts use Fill screen with centered tracking. In Map builder → Display & camera, choose Fill screen, Fit entire map or Fixed zoom. Center or scroll near the edges when the map exceeds the viewport. Configure embedded rooms separately, then Apply interior. Use Walk preview to test. The header full-screen button is available where supported by the browser.

In Map editor, the module view edits mission elements and targets. Select a saved draft from Edit map to place permanent staff on that map, including portal destinations. Choose + Character, click walkable ground, set a role and edit dialogue. Save the draft and publish the layout in Map builder. Role options are Operator, Guard, Storeman, Manager, Employee and Supervisor. Permanent staff are for conversations. Use module characters for mission rules.

After signing in, an account without a saved color chooses an employee uniform before play. Account → Change outfit updates the choice. It persists across devices and progress resets.

In Map builder → Published versions, choose an older snapshot and confirm Delete version. This permanently removes only that snapshot. The latest publication, module assignments and portal targets in saved drafts or published versions are protected. To retire a published portal reference, publish a replacement and remove the older referencing snapshot first.

## Phase 5D — Industrial equipment

Apply equipment.sql after map-version-deletion.sql. In Map builder, choose Equipment and click a template, then click the top-left tile of its footprint. Choose Tools → Move to drag a station or use Find equipment to locate it. The properties panel supports resizing, quarter turns, duplication, deletion and editing. Duplicate assigns a new ID. Undo and redo also cover station changes.

Each floor supports 250 stations with unique equipment codes. Set operation, line, make/model, cycle time in seconds, operator count, status and training notes. Cycle time 0 means unmeasured. Status is descriptive. This phase does not simulate production. Template dimensions are illustrative. Adjust tile dimensions and meters per tile for your floor. Equipment always snaps to tiles, even with prop snapping off.

Walk preview displays nearby equipment details. In gameplay, stand beside a station and press E to inspect it. Stations are solid. Check aisle access and mission routes before publishing. Equipment data travels with the published map or interior. Publish the map and update the module or incoming portal to use its new version.

## Forms and training questions

Apply responses.sql after equipment.sql. In Story editor, select a node and choose Form, Written answer or Multiple choice in Type. Enter a prompt and configure the following options.

- Form supports 1 to 20 short text, long text, number, date or dropdown fields. Choose required or optional and enter dropdown options one per line.
- Written answer records free text. An optional accepted answer enables exact grading after trimming spaces and ignoring capitalization.
- Multiple choice supports 2 to 12 options and a single correct answer. Connect the Correct and Incorrect routes and set score changes independently. Use the original question type for choices with individual branches.

Preview runs without storing submissions. Publish to activate the nodes. Live submissions are validated on the server and stored with the player, module revision, prompt, labels and grading result. Responses shows the owner the latest 100 submissions for the selected module. Restarting does not delete submissions. Use fictional training data and avoid requesting private information.

## Phase 5D.1 — Start triggers and animation

Apply start-events.sql after responses.sql. Existing modules keep automatic entry. Choose the module and use Start · Automatic beside Start node. Select character, zone, object, map entry or automatic. NPCs can be permanent or module characters. Objects include equipment. Module targets must have Entire module visibility. Leave the instruction empty to hide the objective. The optional replay setting restores scores and inventory at module entry and keeps previous submissions.

For D1M2, assign the published HR office map, choose Character interaction and Ms. Farzana, set D1M1 completed as the prerequisite, apply and publish. A prerequisite refers to the immediately preceding completed module. It enables an Explore option and matching portal entry even without an explicit next-module link. A portal to that map uses the eligible module's assigned version and keeps the arrival point if clear. Normal portal travel still uses its pinned version. The server checks progress and event IDs. Proximity is handled by the game client.

In Map editor, select a character and use + Walking path. Click the first destination, then add up to 12 total waypoints. Back and forth retraces the path. Loop to start joins the last point directly to the start. Place turns around obstacles. Choose speed and pause, then Preview walk. Apply map and publish the module for module NPCs. For permanent staff, save the draft, publish the map, and update the version assigned to the module. Animation pauses during dialogue.


### Player progress and attributes
Apply attributes.sql once after start-events.sql before using the updated player. Then apply attribute-scale.sql once to remove the previous 50-point bonus. Attributes start at 0 and cap at 50. Review existing minimum score conditions, which remain absolute. Intelligence and Creativity start with zero change on existing choices.

Apply player-history.sql once after attributes.sql. Module loads visited prompts and selected topics from Supabase per account and playthrough. A full restart starts a new history. Account settings contains Restart game and, for eligible completed modules, Replay current module.

### Phase 5D.2 — Automatic zone portals

Apply zone-portals.sql once after the earlier map and start-event migrations. Existing maps keep their current behavior.

1. Publish the destination map. In Map builder open the source map and choose **+ Zone portal** under Buildings.
2. Drag a rectangle across the walkable end of the path. Choose the destination version and click its map to set the arrival point. Choose a direction and fade, then **Link map**.
3. In **Walk preview**, walk into the marked zone. Two-way trips return when you leave the arrival marker and walk back onto it. A one-way trip has no automatic return. In gameplay, **Return to mission** takes you to the original map start.
4. Publish the source map, assign that version to the module in Story editor and publish the module. Later compatible publications update automatic links.

Select **+ Zone portal** and click a zone to change or remove its link. Keep zones clear of doors, spawn points, mission targets and obstacles. Each independent map supports up to 32 zones. Travel keeps the current objective active. Mission targets on the source map become available again when you return.

### Conversation choices and activity attributes

Apply activity-attributes.sql after player-history.sql, attribute-scale.sql and zone-portals.sql.

- In Map editor select a character. Use Interaction text for the prompt and **+ Conversation choice** for each player response. Enter the character reply and expand **Choice attributes** to change any of the seven scores. Existing topics are already choices. Add up to eight per character.
- **Interaction attributes** apply when talking to a character, reading a sign, inspecting an object or reaching a trigger zone. Equipment has **Inspection attributes** in Map builder. An interaction and a selected response can each award points.
- In Story editor choose **+ Choice** on a dialogue to branch it into a question. Each branch has its own next node and Score changes. Forms and graded questions use the existing submission or correctness routes. Use Objective attributes on intermediate interaction rules and the exploration node's Score changes for the final destination.
- Opening an interaction scores once. Only the first reply selected for each character affects scores, even when its values are zero. Reopen a conversation to read another reply. Scores cap at 50 and a negative total ends the run. A replay restores the score and award history from module entry.
- Other characters remain available before a character-triggered module starts. When the designated character has choices, choose a reply and then **Start module**. Without choices the trigger starts immediately.
- For permanent staff, save the map draft, then publish a new map version. For module characters, apply the map edits and publish the module.

### Phase 5E — Completion sequences

Apply sequences.sql once after activity-attributes.sql. Each published module has one ordered sequence (up to 32 actions) shared by all successful endings. An empty sequence keeps the existing completion flow.

**Guided walk**

1. Open the module that finishes first. In Map editor place the guide with Entire module visibility or use permanent staff. Apply the map.
2. Open Sequence in the module settings. Choose Follow a character. This preset replaces the draft steps after confirmation.
3. Select the guide in Move character and click a gold destination on walkable ground, or select a trigger zone. The preset uses the same point for Wait for player. Edit the dialogue, objective, speed and destination as needed.
4. Select Start module and choose a published module. Use Automatic on that module for immediate dialogue. A separate character, object or zone trigger will still wait for its own interaction.
5. Apply sequence and publish the source module. Complete it in a fresh attempt. Continue from the completion message, watch the guide walk once, then walk to the gold marker. The next module starts on arrival.

**Custom actions**

Move character waits until the guide stops. Follow character automatically walks the player behind the guide. Move player automatically walks to a chosen point. Lock movement blocks manual input until Unlock movement. Wait for player checks the current position when the step becomes active. The player may already be there. Show objective changes the displayed instruction. Wait for seconds pauses for 1–300 seconds. Apply attributes uses the existing score limits. Change map uses a published door or zone portal and its arrival point. Subsequent actions use the linked map's permanent characters. Start module is optional and must come last. It takes precedence over the ending's normal module link.

Completed steps are saved to the player's progress. Reloading replays only the unfinished action from its last checkpoint. During the sequence, normal free-roam interactions and automatic portals are suspended. A new publication does not retroactively run a sequence for an older completed revision.

### Phase 5F — Character library

Apply character-library.sql once after sequences.sql. Open Story editor → Map editor. Select a module for local conversations or choose a map draft for permanent staff.

1. Select an existing character and choose **Save to library**. Edit the shared profile, then **Save and link**. Apply the map and publish the module, or save and publish the map draft.
2. In another module or map, choose **Character library**. Search the cards, choose **Add to map**, then click walkable ground. **Add with dialogue** also copies the profile's default prompt and choices. Copied text stays independent. Scores, paths, scope, goals and triggers always belong to the placement.
3. To connect an already placed character without losing its activities, select **Link existing profile** and choose **Link selected**. **Unlink character** keeps a local copy. Save the placement after either action.
4. The **Existing characters** list lets you create profiles from other modules and saved maps. Importing there leaves the source independent. To link the original too, reopen its module or draft and use Link existing profile. Names alone never merge characters.

**Edit shared profile** updates the name, role, designation, department, gender and appearance on all linked placements when reloaded, including old map versions. Profile edits save immediately. Closing the editor without publishing does not undo them. Duplicate creates a new identity. The usage list includes direct module links, map drafts and published map versions. A saved reference prevents deletion.

For a same-map sequence handoff, put the same library profile in both modules. In the receiving module enable **Keep position from previous sequence**. The game uses the final character location from a Move character or Follow character action when the location and walking path remain valid. The handoff is stored locally with the player's position. Leave this unchecked for independent starting points.

### Cross-map exploration

Apply cross-map.sql after character-library.sql. Open an exploration node in Story editor and choose **Destination map**. The list follows published building and zone links from the assigned map and includes parent campuses with a building entrance to that map. The route shown below the selector identifies the path used for the mission.

For example, in an Office - HR module, choose Factory Map-1 via D1M1, **Building entrance**, then **Printing**. Set the mission instructions, choose the next node under **On arrival**, and publish the HR module. The player exits HR, walks to Printing and presses E. The existing module advances at that door, without starting another module.

For a character, select a permanent character placed on the destination layout. For a zone, click an open tile in the preview. The player walks onto the highlighted tile. Existing required objectives on the starting map still apply. Choose a two-way portal if the player needs to return. The mission follows the same target ID on compatible new publications.

### Automatic map updates

Apply live-maps.sql after cross-map.sql. Existing portal links and campus assignments follow the latest published version by default. Saving a draft has no effect on play. Use **Publish map** once after editing. Reload the player to start using the new layouts. Player coordinates are version-specific.

To keep a specific door or zone on one publication, choose **Pin version** in Portal editor and publish its source map. To keep a module on one publication, choose **Assign campus → Pin a version** and publish the module. Pinning a campus does not pin the destinations of its outgoing links.

If publication fails because an entrance is blocked, change the arrival tile or clear the obstruction. Keep existing target IDs when editing buildings and characters. The previous published map remains available while you correct the saved draft.

### Items and building discovery

Apply item-library.sql after live-maps.sql, then apply item-settings.sql. Open Map builder → Items and use search or filter by category. Gardening and Office furniture each contain 16 props. They use no imported PNG slots. Place a prop or select one with Move. Rotate in 90° steps, resize from 25% to 400%, or uncheck Allow walk-through to block movement across its rectangular footprint. Painted floor fixtures and walls use tile controls.

Use People & signs in the map builder to place shared characters and signs. Choose Apply to map, then save and publish. Players approach a sign and press E or tap its prompt. Leave space around exits and other interactions. Use the story's module map editor for encounters specific to one module.

Under Layout → Building names, choose Reveal at entrance (the existing default), Reveal on approach (within 1.5 tiles of any side), Always show, or Keep hidden. Walk preview shows the selected behavior. Editing still shows building names. Hidden mode keeps entry available with a generic prompt. Authored mission instructions are unchanged. Discovered labels persist locally for that map version and playthrough. Save and publish to change the player experience.

### Phase 5F.1 — Exit points and nested return routes

Apply map-exits.sql once after item-settings.sql. In Map builder select the map the player is leaving. Choose **+ Exit point**, then click a walkable tile or drag over a rectangular area. Name the exit, choose **Press E or tap** or **Automatic**, and decide whether to display the marker. Pick the destination and click its map for the blue arrival point. Choose **Save exit**, try **Walk preview**, then **Publish map**. Click an existing exit with the same tool to edit it or remove the link.

Manual exits can share a spawn or arrival point. Automatic exits must be away from arrival points and trigger only on entry. Keep the destination clear of building entrances, other automatic portals and obstacles. Multiple exits are supported within the 32-zone limit. Latest links follow new publications. Pinned versions stay fixed.

When a building door starts a module, the game remembers the source module, intermediate portals and actual door in the local playthrough. After reload it resolves the saved route against published maps. Without a saved route it searches prior module maps for a matching door. A configured exit back to the parent takes precedence over the generated EXIT marker. Returning to a previously visited map in the route unwinds the trail. This keeps the intermediate factory's own return point available.
