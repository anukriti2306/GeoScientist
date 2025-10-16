import React, { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { Database, BarChart3, PieChart as PieChartIcon, TrendingUp, Download, Filter, Eye } from 'lucide-react';

interface DataPanelProps {
  geoData?: any[];
  tasks?: any[];
}

const DataPanel: React.FC<DataPanelProps> = ({ geoData = [], tasks = [] }) => {
  const [activeTab, setActiveTab] = useState('attributes');

  // Sample geospatial data
  const sampleAttributes = [
    { id: 1, name: 'Population Density', value: '1,247 per km²', type: 'demographic', confidence: 0.94 },
    { id: 2, name: 'Land Use Type', value: 'Mixed Urban', type: 'land_use', confidence: 0.87 },
    { id: 3, name: 'Elevation Range', value: '45-127m', type: 'topographic', confidence: 0.99 },
    { id: 4, name: 'Climate Zone', value: 'Temperate Continental', type: 'climate', confidence: 0.91 },
    { id: 5, name: 'Water Bodies', value: '3 major rivers', type: 'hydrography', confidence: 0.88 },
    { id: 6, name: 'Transportation', value: 'Highway + Rail', type: 'infrastructure', confidence: 0.95 },
  ];

  const populationData = [
    { name: 'Urban Core', value: 850000, percentage: 45 },
    { name: 'Suburban', value: 650000, percentage: 35 },
    { name: 'Rural', value: 380000, percentage: 20 },
  ];

  const timeSeriesData = [
    { year: '2018', population: 1.65, temperature: 14.2, precipitation: 750 },
    { year: '2019', population: 1.72, temperature: 14.8, precipitation: 680 },
    { year: '2020', population: 1.78, temperature: 15.1, precipitation: 720 },
    { year: '2021', population: 1.85, temperature: 15.4, precipitation: 650 },
    { year: '2022', population: 1.91, temperature: 15.9, precipitation: 580 },
    { year: '2023', population: 1.98, temperature: 16.2, precipitation: 620 },
  ];

  const landUseData = [
    { name: 'Residential', value: 35, color: '#3B82F6' },
    { name: 'Commercial', value: 25, color: '#10B981' },
    { name: 'Industrial', value: 20, color: '#F59E0B' },
    { name: 'Green Space', value: 15, color: '#22C55E' },
    { name: 'Water', value: 5, color: '#06B6D4' },
  ];

  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      demographic: 'bg-blue-500',
      land_use: 'bg-green-500',
      topographic: 'bg-amber-500',
      climate: 'bg-purple-500',
      hydrography: 'bg-cyan-500',
      infrastructure: 'bg-orange-500',
    };
    return colors[type] || 'bg-gray-500';
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.9) return 'text-success';
    if (confidence >= 0.8) return 'text-warning';
    return 'text-destructive';
  };

  return (
    <div className="h-full bg-background">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
        <div className="p-4 border-b border-border bg-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-geo-primary" />
              <h2 className="text-lg font-semibold text-foreground">Geospatial Data</h2>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm">
                <Filter className="h-4 w-4 mr-2" />
                Filter
              </Button>
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
            </div>
          </div>
          
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="attributes" className="flex items-center gap-2">
              <Eye className="h-4 w-4" />
              Attributes
            </TabsTrigger>
            <TabsTrigger value="charts" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Charts
            </TabsTrigger>
            <TabsTrigger value="trends" className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Trends
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 overflow-auto">
          <TabsContent value="attributes" className="p-4 space-y-4 m-0">
            <Card className="data-table">
              <div className="p-4 border-b border-border">
                <h3 className="text-sm font-medium text-foreground">Regional Attributes</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {sampleAttributes.length} attributes identified for selected region
                </p>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Attribute</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Confidence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sampleAttributes.map((attr) => (
                    <TableRow key={attr.id}>
                      <TableCell className="font-medium">{attr.name}</TableCell>
                      <TableCell>{attr.value}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={`${getTypeColor(attr.type)} text-white`}>
                          {attr.type.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className={getConfidenceColor(attr.confidence)}>
                        {(attr.confidence * 100).toFixed(0)}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>

            {tasks.length > 0 && (
              <Card className="data-table">
                <div className="p-4 border-b border-border">
                  <h3 className="text-sm font-medium text-foreground">Analysis Tasks</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Generated from latest chat query
                  </p>
                </div>
                <div className="p-4 space-y-3">
                  {tasks.map((task) => (
                    <div key={task.id} className="flex items-start gap-3 p-3 bg-muted/30 rounded-lg">
                      <div className={`w-3 h-3 rounded-full mt-1 ${
                        task.status === 'completed' ? 'bg-success' : 'bg-warning'
                      }`} />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-foreground">{task.description}</p>
                        {task.result && (
                          <p className="text-xs text-muted-foreground mt-1">{task.result}</p>
                        )}
                      </div>
                      <Badge variant={task.status === 'completed' ? 'default' : 'secondary'}>
                        {task.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="charts" className="p-4 space-y-4 m-0">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="chart-container">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-foreground">Population Distribution</h3>
                  <BarChart3 className="h-4 w-4 text-geo-primary" />
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={populationData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '6px',
                        fontSize: '12px'
                      }} 
                    />
                    <Bar dataKey="value" fill="hsl(var(--chart-1))" />
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card className="chart-container">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-foreground">Land Use Distribution</h3>
                  <PieChartIcon className="h-4 w-4 text-geo-primary" />
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={landUseData}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, value }) => `${name} ${value}%`}
                    >
                      {landUseData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '6px',
                        fontSize: '12px'
                      }} 
                    />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="trends" className="p-4 space-y-4 m-0">
            <Card className="chart-container">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-foreground">Population Growth Trend</h3>
                <TrendingUp className="h-4 w-4 text-geo-primary" />
              </div>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={timeSeriesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="year" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px',
                      fontSize: '12px'
                    }} 
                  />
                  <Line type="monotone" dataKey="population" stroke="hsl(var(--chart-1))" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card className="chart-container">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-foreground">Climate Trends</h3>
                <TrendingUp className="h-4 w-4 text-geo-secondary" />
              </div>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={timeSeriesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="year" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px',
                      fontSize: '12px'
                    }} 
                  />
                  <Line type="monotone" dataKey="temperature" stroke="hsl(var(--chart-2))" strokeWidth={2} />
                  <Line type="monotone" dataKey="precipitation" stroke="hsl(var(--chart-3))" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
};

export default DataPanel;