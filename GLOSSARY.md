# Chronographia

A browser library that shows the history of how something developed (aircraft, photography, ...) as an interactive horizontal timeline. It is for historical data only, not general time-based visualisation.

## Language

### Content

**Item**:
One entry in the history being shown, such as an aircraft model or a camera, displayed with an image, a title and a short description.
_Avoid_: Event, node, entry, article

**Relation**:
A link from one **Item** to another whose kind (such as variant-of or influenced) says how they are connected and what its direction means, regardless of which **Item** came first in time. Some kinds, such as competitor, are symmetric and have no direction.
_Avoid_: Link, edge, connection, dependency

**Milestone**:
A named **Historical Date** in an **Item**'s history, such as first-flight for an aircraft or peak for a photographic style. Its name is one of the kinds declared on the **Timeline**, chosen by whoever supplies the data, not by the library. Every **Item** has at least one.
_Avoid_: Event, date, phase

**Placement Milestone**:
The **Milestone** that decides where an **Item** sits on the **Timeline**: the first one the **Item** has, in the order the **Timeline** declares its **Milestone** kinds.
_Avoid_: Anchor date, key date

**Span**:
The stretch of time between two of an **Item**'s **Milestones** that the **Timeline** is configured to draw as a bar, such as a service period.
_Avoid_: Range, duration, interval

**Historical Date**:
A point in time together with how precisely it is known (century, decade, year, month or day), optionally marked as uncertain, either as approximate ("c. 1953") or as lying between two bounds.
_Avoid_: Timestamp, date

**Lineage**:
A **Lineage Root** together with the **Items** reachable from it through **Lineage Relations**, such as the MiG-21 and its dozens of versions. **Lineages** form a graph, not necessarily a tree, and one **Item** can belong to more than one.
_Avoid_: Family, group, branch, tree

**Lineage Relation**:
A **Relation** whose kind the **Timeline** is configured to treat as defining **Lineages**, such as variant-of for aircraft or student-of for photographers.
_Avoid_: Parent link, hierarchy

**Lineage Root**:
An **Item** that appears on the **Main View** and stands for its **Lineage** there, such as the MiG-21. An **Item**'s data marks it either a **Lineage Root** or only a member of another **Lineage**, and an **Item** inserted without saying which is marked a **Lineage Root**. A **Lineage** never extends past another **Lineage Root**, so the Seafire is a root of its own **Lineage** and also a single member of the Spitfire's.
_Avoid_: Parent, base model

**Tag**:
A key and value an **Item** carries to classify it without linking it to another **Item**, such as manufacturer: Tupolev, role: civil or style: pictorialism. An **Item** can have several values for the same key.
_Avoid_: Category, attribute, facet, label

### Views

**Timeline**:
The interactive component that shows one or more **Threads** stacked vertically along a shared, zoomable time axis, with **Relations** drawn within and between them.
_Avoid_: Chart, visualisation

**Time Model**:
The pluggable interface through which a **Timeline** reads time and divides it into units. Only a calendar model is built now: millisecond time based on JS `Date`, correctly handling years 0–99, with units from centuries down to days and below, within zoom bounds set per **Timeline**, over a supported time range of the whole calendar years inside JS `Date`'s limits, which a **Timeline**'s time bounds can narrow.
_Avoid_: Calendar, time scale, clock

**Thread**:
A horizontal band of the **Timeline** showing one selection of **Items** (the **Main View** or one **Lineage**), optionally narrowed by a **Filter** and divided into **Sections**.
_Avoid_: Lane, row, track, group, swimlane

**Section**:
A labelled division of a **Thread** holding the **Items** that share one value of the **Tag** key the **Thread** is grouped by, such as one manufacturer. An **Item** with several values appears in each matching **Section**, and one with no value appears in an Unassigned **Section**.
_Avoid_: Group, lane, row, category

**Tier**:
One of the levels inside a **Thread** (or **Section**) that **Items** are stacked into, so their boxes don't overlap; worked out by the library from the current zoom, never by **Relations**.
_Avoid_: Row, level, lane

**Filter**:
A condition on **Tags** that narrows which **Items** a **Thread** shows, such as role: civil.
_Avoid_: Query, selection, view

**Ghost**:
A faint stand-in for an **Item** that a **Filter** excludes, drawn only as the far end of a **Relation** from a visible **Item**, such as the Tu-16 bomber when only civil aircraft are shown.
_Avoid_: Placeholder, phantom, stub

**Main View**:
The **Thread** showing the whole history, where each **Lineage** appears once as its **Lineage Root**.
_Avoid_: Overview, home view

**Lineage View**:
A **Thread** showing a single **Lineage**: its **Lineage Root** together with all its members. It can be opened as its own **Timeline** or expanded as a further **Thread** below the **Main View**.
_Avoid_: Detail view, family view

**Cluster**:
A marker that stands in for several **Items** that are too close together in time to show separately at the current zoom.
_Avoid_: Group, bundle, stack

**Gap**:
A stretch of a **Thread** whose **Items** have not been loaded yet, drawn as a placeholder until they arrive.
_Avoid_: Hole, missing data, loading area

**Lifted Relation**:
A **Relation** drawn to the visible **Lineage Root** of an **Item** that is hidden inside a collapsed **Lineage**, shown muted and labelled with the hidden **Item**, such as MiG-21 to F-4 "via F-4E".
_Avoid_: Proxy relation, rolled-up link

**Card**:
The popup showing an **Item** with its **Item Details**, opened by clicking the **Item** on the **Timeline**.
_Avoid_: Modal, details panel

### Data

**Data Source**:
What the host page provides to answer the **Timeline**'s requests for the **Items** and **Relations** of a **Thread** within a stretch of time, and for **Item Details**.
_Avoid_: Backend, API, provider, store

**Item Details**:
The extended content of an **Item**, such as its long description and extra images, fetched only when its **Card** opens.
_Avoid_: Full item, extended data
