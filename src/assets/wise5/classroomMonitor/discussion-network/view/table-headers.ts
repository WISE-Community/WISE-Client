export interface TableHeader {
  label: string;
  definition: string;
}

export function definitionLabel(label: string): string {
  return $localize`:@@snaColumnDefinition:Definition of ${label}:column:`;
}

export function tableHeaders(unit: 'team' | 'student', directed: boolean): TableHeader[] {
  const community: TableHeader = {
    label: $localize`:@@snaCommunityColumn:Community`,
    definition: directed
      ? $localize`Community found by the Louvain method; not a peer group`
      : $localize`Community found by the Louvain method with direction ignored; not a peer group`
  };
  if (unit === 'team') {
    const team = [
      {
        label: $localize`Team`,
        definition: $localize`:@@snaTeamColumnHelp:A team of students. Select one to see only its replies in the network.`
      },
      { label: $localize`Posts`, definition: $localize`Posts and replies the team submitted` }
    ];
    return directed
      ? [
          ...team,
          {
            label: $localize`Replied to`,
            definition: $localize`Number of different teams this team replied to (out-degree)`
          },
          {
            label: $localize`Replied by`,
            definition: $localize`Number of different teams that replied to this team (in-degree)`
          },
          {
            label: $localize`Replies out`,
            definition: $localize`Replies this team wrote to other teams (weighted out-degree)`
          },
          {
            label: $localize`Replies in`,
            definition: $localize`Replies other teams wrote to this team (weighted in-degree)`
          },
          {
            label: $localize`Betweenness`,
            definition: $localize`Betweenness centrality: for each ordered pair (s, t) of other teams, the share of shortest directed reply paths from s to t that pass through this team, summed; unweighted, not normalized`
          },
          community
        ]
      : [
          ...team,
          {
            label: $localize`Contacts`,
            definition: $localize`Number of different teams this team replied to or was replied to by (degree)`
          },
          {
            label: $localize`Replies exchanged`,
            definition: $localize`Replies between this team and other teams, both ways (weighted degree)`
          },
          {
            label: $localize`Betweenness`,
            definition: $localize`Betweenness centrality ignoring direction: for each pair of other teams, the share of shortest paths between them that pass through this team, summed; unweighted, not normalized`
          },
          community
        ];
  }
  const student = [
    {
      label: $localize`Student`,
      definition: $localize`:@@snaStudentColumnHelp:A student. Select one to see only their replies in the network.`
    },
    {
      label: $localize`Posts`,
      definition: $localize`Posts and replies this student is recorded or inferred as an author of`
    }
  ];
  return directed
    ? [
        ...student,
        {
          label: $localize`Replied to`,
          definition: $localize`Number of different students this student replied to (out-degree)`
        },
        {
          label: $localize`Replied by`,
          definition: $localize`Number of different students who replied to this student (in-degree)`
        },
        {
          label: $localize`Replies out`,
          definition: $localize`Replies this student wrote to other students (weighted out-degree); a reply with several authors on either side counts as a share`
        },
        {
          label: $localize`Replies in`,
          definition: $localize`Replies other students wrote to this student (weighted in-degree); a reply with several authors on either side counts as a share`
        },
        {
          label: $localize`Betweenness`,
          definition: $localize`Betweenness centrality: for each ordered pair (s, t) of other students, the share of shortest directed reply paths from s to t that pass through this student, summed; unweighted, not normalized`
        },
        community
      ]
    : [
        ...student,
        {
          label: $localize`Contacts`,
          definition: $localize`Number of different students this student replied to or was replied to by (degree)`
        },
        {
          label: $localize`Replies exchanged`,
          definition: $localize`Replies between this student and other students, both ways (weighted degree); a reply with several authors on either side counts as a share`
        },
        {
          label: $localize`Betweenness`,
          definition: $localize`Betweenness centrality ignoring direction: for each pair of other students, the share of shortest paths between them that pass through this student, summed; unweighted, not normalized`
        },
        community
      ];
}
